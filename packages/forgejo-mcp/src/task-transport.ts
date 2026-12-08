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
import { connectAuthenticated, createWatchTasks } from "./tools";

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
  const operation = Effect.tryPromise({
    try: async (signal) => {
      const tasks = createWatchTasks(store, user, () =>
        connectAuthenticated(config, user, signal, connect),
      );
      if (request.method === "tools/call") return tasks.watch(request.args, request.declaresTasks);
      const run = request.method === "tasks/get" ? tasks.get : tasks.cancel;
      return run(request.taskId, request.declaresTasks);
    },
    catch: (error) =>
      error instanceof ProtocolError
        ? error
        : new ProtocolError(ProtocolErrorCode.InternalError, "Internal error"),
  }).pipe(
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
