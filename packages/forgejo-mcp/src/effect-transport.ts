import { Context, Effect } from "effect";
import { McpProtocol, McpSchema, McpServer } from "effect/ai";
import { HttpRouter } from "effect/http";
import type { connectForgejo, ForgejoClient } from "@wyattjoh/forgejo";
import packageJson from "../package.json";
import { TASKS_EXTENSION } from "./tasks";
import type { AuthenticatedUser } from "./auth";
import type { McpConfig } from "./config";
import {
  catalogOutcome,
  connectAuthenticated,
  failedRequest,
  standardTools,
  toolFailure,
  type LegacyToolHandlers,
  watchDescriptor,
} from "./tools";

class AuthorizedRequest extends Context.Service<
  AuthorizedRequest,
  { user: AuthenticatedUser; connected: () => Promise<ForgejoClient>; declaresTasks: boolean }
>()("@wyattjoh/forgejo-mcp/AuthorizedRequest") {}

/**
 * Builds request-scoped Effect MCP handlers for use after HTTP admission and auth.
 * @param config Deployment policy and approved origins.
 * @param connect Optional Forgejo connection override.
 * @param hasTasks Whether a Tasks adapter owns watch and Tasks calls.
 * @returns The modern HTTP handler, SDK delegates, and their disposal boundary.
 */
export function createEffectTransport(
  config: McpConfig,
  connect: typeof connectForgejo | undefined,
  hasTasks: boolean,
) {
  const entries = standardTools(config);
  const tools = new Map(entries.map((entry) => [entry.tool.name, entry]));
  const descriptors = entries.map(({ tool }) => tool);
  const watch = hasTasks ? watchDescriptor(config) : undefined;
  const list = Effect.map(AuthorizedRequest, ({ declaresTasks }) =>
    declaresTasks && watch ? [...descriptors, watch] : descriptors,
  );
  const call = Effect.fnUntraced(
    function* (name: string, args: Record<string, unknown>) {
      const entry = tools.get(name);
      if (!entry) return toolFailure("Unknown or unauthorized tool");
      const parsed = entry.schema.safeParse(args);
      if (!parsed.success) return toolFailure("Invalid tool arguments");
      const { user, connected } = yield* AuthorizedRequest;
      const client = yield* Effect.tryPromise(connected);
      const outcome = yield* Effect.tryPromise(() => entry.run(user, client, parsed.data));
      return catalogOutcome(config, user, outcome);
    },
    Effect.catch(() => Effect.succeed(failedRequest)),
  );
  const registrations = McpServer.toolSource({
    list: Effect.map(list, (tools) => tools.map((tool) => new McpSchema.Tool(tool))),
    call: (name, args) =>
      Effect.map(call(name, args), (result) => new McpSchema.CallToolResult(result)),
  });
  // Share only registration metadata. Each POST owns its MCP server fiber and authenticated context.
  const { handler, dispose } = HttpRouter.toWebHandler(
    McpServer.layerHttpRequestScoped({
      name: "forgejo",
      version: packageJson.version,
      path: "/mcp",
      protocols: [McpProtocol.v2026_07_28],
      allowedOrigins: config.allowedOrigins,
      extensions: watch ? { [TASKS_EXTENSION]: {} } : undefined,
      registrations,
    }),
    { disableLogger: true },
  );
  const connection = (user: AuthenticatedUser, signal: AbortSignal) => {
    let client: Promise<ForgejoClient> | undefined;
    return () => (client ??= connectAuthenticated(config, user, signal, connect));
  };
  const fetchStandard = async (
    request: Request,
    user: AuthenticatedUser,
    signal: AbortSignal,
    {
      method,
      declaresTasks,
      normalizedNameHeader,
    }: {
      method: string;
      declaresTasks: boolean;
      normalizedNameHeader: string | undefined;
    },
  ) => {
    const headers = new Headers(request.headers);
    // The established JSON route does not require Accept. Standard requests already passed the
    // public JSON media-type and Origin rules; normalize those headers for Effect's handler.
    headers.set("Accept", "application/json, text/event-stream");
    headers.set("Content-Type", "application/json");
    if (headers.get("Origin") === "") headers.delete("Origin");
    if (normalizedNameHeader !== undefined) headers.set("Mcp-Name", normalizedNameHeader);
    const response = await handler(
      new Request(request, { headers, signal }),
      Context.make(AuthorizedRequest, { user, connected: connection(user, signal), declaresTasks }),
    );
    return projectStandardResponse(method, response);
  };

  // The SDK owns stateless 2025 framing and modern compatibility envelopes, but invokes the
  // same Effect tool operations directly without making another HTTP request.
  const legacyTools = (user: AuthenticatedUser, signal: AbortSignal): LegacyToolHandlers => {
    const connected = connection(user, signal);
    const run = <A>(
      operation: Effect.Effect<A, never, AuthorizedRequest>,
      declaresTasks: boolean,
    ) =>
      Effect.runPromise(
        Effect.provideService(operation, AuthorizedRequest, { user, connected, declaresTasks }),
        { signal },
      );
    return {
      list: async (declaresTasks) => ({ tools: await run(list, declaresTasks) }),
      call: (name, args) => run(call(name, args), false).catch(() => failedRequest),
    };
  };
  return { fetchStandard, legacyTools, dispose };
}

/** Projects Effect's default capability/annotation fields to the existing public JSON shape. */
async function projectStandardResponse(method: string, response: Response): Promise<Response> {
  if (method === "tools/call" || !response.ok) return response;
  const body = await response.json();
  if (method === "server/discover" && body.result?.capabilities) {
    const { extensions } = body.result.capabilities;
    body.result.capabilities = extensions ? { tools: {}, extensions } : { tools: {} };
  } else if (method === "tools/list" && body.result?.tools) {
    for (const tool of body.result.tools) {
      if (tool.annotations?.idempotentHint === false) delete tool.annotations.idempotentHint;
    }
  }
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return Response.json(body, { status: response.status, headers });
}
