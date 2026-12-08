import {
  ProtocolError,
  ProtocolErrorCode,
  SERVER_INFO_META_KEY,
} from "@modelcontextprotocol/server";
import type { connectForgejo } from "@wyattjoh/forgejo";
import { Effect } from "effect";
import packageJson from "../package.json";
import type { AuthenticatedUser } from "./auth";
import type { McpConfig } from "./config";
import type { TaskStore } from "./tasks";
import { createWatchTasks, watchConnection } from "./tools";

const jsonHeaders = { "Content-Type": "application/json" };

type TaskRequest = { id: string | number; declaresTasks: boolean } & (
  | { method: "tools/call"; args: Record<string, unknown> }
  | { method: "tasks/get" | "tasks/cancel"; taskId: string }
);

/** Serves the Tasks extension after modern HTTP admission and OAuth authentication. */
export async function serveTaskRequest(
  config: McpConfig,
  connect: typeof connectForgejo | undefined,
  user: AuthenticatedUser,
  signal: AbortSignal,
  store: TaskStore,
  request: TaskRequest,
): Promise<Response> {
  const tasks = createWatchTasks(store, user, watchConnection(config, user, connect));
  const operation = Effect.gen(function* () {
    if (request.method === "tools/call")
      return yield* tasks.watch(request.args, request.declaresTasks);
    if (request.method === "tasks/get")
      return yield* tasks.get(request.taskId, request.declaresTasks);
    return yield* tasks.cancel(request.taskId, request.declaresTasks);
  }).pipe(
    Effect.scoped,
    Effect.mapError((error) =>
      error instanceof ProtocolError
        ? error
        : new ProtocolError(ProtocolErrorCode.InternalError, "Internal error"),
    ),
    Effect.map((result) =>
      Response.json(
        {
          jsonrpc: "2.0",
          id: request.id,
          result: {
            resultType: "complete",
            ...result,
            _meta: { [SERVER_INFO_META_KEY]: { name: "forgejo", version: packageJson.version } },
          },
        },
        { headers: jsonHeaders },
      ),
    ),
    Effect.catch(({ code, message, data }) =>
      Effect.succeed(
        Response.json(
          { jsonrpc: "2.0", id: request.id, error: { code, message, data } },
          {
            headers: jsonHeaders,
            status: code === ProtocolErrorCode.MissingRequiredClientCapability ? 400 : 200,
          },
        ),
      ),
    ),
  );
  return Effect.runPromise(operation, { signal }).catch((error) => {
    if (signal.aborted) return new Response(null, { status: 499 });
    throw error;
  });
}
