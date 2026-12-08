import { Context, Effect } from "effect";
import { McpProtocol, McpSchema, McpServer } from "effect/ai";
import { HttpRouter } from "effect/http";
import { type connectForgejo, repoView, repoViewClientLayer } from "@wyattjoh/forgejo";
import packageJson from "../package.json";
import type { AuthenticatedUser } from "./auth";
import type { McpConfig } from "./config";
import { toolResult } from "./explore";
import {
  catalogInvocation,
  catalogTool,
  connectAuthenticated,
  failedRequest,
  mcpCatalog,
  toolFailure,
} from "./tools";

class AuthorizedRequest extends Context.Service<
  AuthorizedRequest,
  { user: AuthenticatedUser; signal: AbortSignal }
>()("@wyattjoh/forgejo-mcp/AuthorizedRequest") {}

/** Build the opt-in, modern-only transport. Call it only after the app admits the request. */
export function createEffectTransport(
  config: McpConfig,
  connect: typeof connectForgejo | undefined,
) {
  const definition = mcpCatalog(config).find(
    ({ name, mutation }) => name === "repo view" && !mutation,
  );
  if (!definition) throw new Error("Missing read-only repo view catalog leaf");
  const { schema, tool } = catalogTool(config, definition);
  const registrations = McpServer.toolSource({
    list: Effect.succeed([new McpSchema.Tool(tool)]),
    owns: (name) => name === tool.name,
    call: Effect.fnUntraced(
      function* (_name, args) {
        const parsed = schema.safeParse(args);
        if (!parsed.success)
          return new McpSchema.CallToolResult(toolFailure("Invalid tool arguments"));
        const { user, signal } = yield* AuthorizedRequest;
        const client = yield* Effect.tryPromise(() =>
          connectAuthenticated(config, user, signal, connect),
        );
        const { input, invoke } = catalogInvocation(config, user, client, parsed.data);
        const outcome = yield* repoView(input).pipe(
          Effect.provide(repoViewClientLayer({ invoke })),
        );
        return new McpSchema.CallToolResult(toolResult(outcome, outcome.status === "error"));
      },
      Effect.catch(() => Effect.succeed(new McpSchema.CallToolResult(failedRequest))),
    ),
  });
  // Share only registration metadata. Each POST owns its MCP server fiber and authenticated context.
  const { handler } = HttpRouter.toWebHandler(
    McpServer.layerHttpRequestScoped({
      name: "forgejo",
      version: packageJson.version,
      path: "/mcp",
      protocols: [McpProtocol.v2026_07_28],
      allowedOrigins: config.allowedOrigins,
      registrations,
    }),
    { disableLogger: true },
  );
  return (request: Request, user: AuthenticatedUser, signal: AbortSignal) => {
    // The modern SDK's JSON route does not require Accept. Supply both media types
    // to Effect's internal POST adapter; this tracer does not send notifications.
    const headers = new Headers(request.headers);
    headers.set("Accept", "application/json, text/event-stream");
    return handler(
      new Request(request, { headers, signal }),
      Context.make(AuthorizedRequest, { user, signal }),
    );
  };
}
