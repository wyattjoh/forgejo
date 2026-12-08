import { Context, Effect } from "effect";
import { McpProtocol, McpSchema, McpServer } from "effect/ai";
import { HttpRouter } from "effect/http";
import {
  type connectForgejo,
  type ForgejoClient,
  repoView,
  repoViewClientLayer,
} from "@wyattjoh/forgejo";
import packageJson from "../package.json";
import { TASKS_EXTENSION } from "./tasks";
import type { AuthenticatedUser } from "./auth";
import type { McpConfig } from "./config";
import {
  catalogInvocation,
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
 * Builds the opt-in, request-scoped Effect MCP server. Only use after HTTP admission and auth.
 * @param config Deployment policy and approved origins.
 * @param connect Optional Forgejo connection override.
 * @param mode Catalog tools offered and write transport options.
 * @param hasTasks Whether a Tasks adapter owns watch and Tasks calls.
 * @returns Authenticated HTTP handlers and their disposal boundary.
 */
export function createEffectTransport(
  config: McpConfig,
  connect: typeof connectForgejo | undefined,
  mode: "tracer" | "standard" | "workflow" | "all",
  hasTasks: boolean,
) {
  const tracer = mode === "tracer";
  const dispatch = mode === "workflow";
  const all = mode === "all";
  const standard = mode === "standard" || all;
  const entries = standardTools(config).filter(({ command }) =>
    dispatch
      ? command?.name === "workflow run" && command.mutation
      : !tracer || command?.name === "repo view",
  );
  const tools = new Map(entries.map((entry) => [entry.tool.name, entry]));
  const descriptors = entries.map(({ tool }) => new McpSchema.Tool(tool));
  const watch = hasTasks && standard ? new McpSchema.Tool(watchDescriptor(config)) : undefined;
  const registrations = McpServer.toolSource({
    list: Effect.map(AuthorizedRequest, ({ declaresTasks }) =>
      declaresTasks && watch ? [...descriptors, watch] : descriptors,
    ),
    owns: standard ? undefined : (name) => tools.has(name),
    call: Effect.fnUntraced(
      function* (name, args) {
        const entry = tools.get(name);
        if (!entry || (!all && !dispatch && entry.command?.mutation))
          return new McpSchema.CallToolResult(toolFailure("Unknown or unauthorized tool"));
        const parsed = entry.schema.safeParse(args);
        if (!parsed.success)
          return new McpSchema.CallToolResult(toolFailure("Invalid tool arguments"));
        const { user, connected } = yield* AuthorizedRequest;
        const client = yield* Effect.tryPromise(connected);
        const outcome =
          entry.command?.name === "repo view"
            ? yield* runRepoView(config, user, client, parsed.data)
            : yield* Effect.tryPromise(() => entry.run(user, client, parsed.data));
        return new McpSchema.CallToolResult(catalogOutcome(config, user, outcome));
      },
      Effect.catch(() => Effect.succeed(new McpSchema.CallToolResult(failedRequest))),
    ),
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
    return () => (client ??= connectAuthenticated(config, user, signal, connect, dispatch, all));
  };
  const invoke = (
    request: Request,
    signal: AbortSignal,
    context: typeof AuthorizedRequest.Service,
  ) => {
    // The modern SDK's JSON route does not require Accept. These methods don't send SSE events.
    const headers = new Headers(request.headers);
    headers.set("Accept", "application/json, text/event-stream");
    if (headers.get("Origin") === "") headers.delete("Origin");
    // Standard reads and guarded workflow calls already passed the public JSON media-type rules.
    if (!tracer) headers.set("Content-Type", "application/json");
    return handler(
      new Request(request, { headers, signal }),
      Context.make(AuthorizedRequest, context),
    );
  };
  const fetch = (
    request: Request,
    user: AuthenticatedUser,
    signal: AbortSignal,
    declaresTasks = false,
  ) => invoke(request, signal, { user, connected: connection(user, signal), declaresTasks });
  const fetchStandard = async (
    request: Request,
    user: AuthenticatedUser,
    signal: AbortSignal,
    admission: { method: string; declaresTasks: boolean; normalizedNameHeader: string | undefined },
  ) => {
    if (admission.normalizedNameHeader !== undefined) {
      const headers = new Headers(request.headers);
      headers.set("Mcp-Name", admission.normalizedNameHeader);
      request = new Request(request, { headers, signal });
    }
    return projectStandardResponse(
      admission.method,
      await fetch(request, user, signal, admission.declaresTasks),
    );
  };

  // Effect 4.2 only offers sessionful adapters for 2025 revisions. The SDK keeps the
  // stateless handshake, batching and JSON framing; admitted tools still run here.
  const legacyTools = (
    user: AuthenticatedUser,
    signal: AbortSignal,
    writesOnly = false,
  ): LegacyToolHandlers => {
    const context = { user, connected: connection(user, signal), declaresTasks: false };
    const dispatch = async (
      method: "tools/list" | "tools/call",
      name?: string,
      args?: Record<string, unknown>,
    ) => {
      const request = new Request(new URL("/mcp", config.publicUrl), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2026-07-28",
          "Mcp-Method": method,
          ...(name === undefined ? {} : { "Mcp-Name": name }),
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method,
          params: {
            ...(name === undefined ? {} : { name, arguments: args }),
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientInfo": {
                name: "forgejo-legacy-adapter",
                version: packageJson.version,
              },
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
      });
      return projectStandardResponse(method, await invoke(request, signal, context));
    };
    return {
      ...(writesOnly ? { sdkList: true } : {}),
      shouldCall: (name) => {
        const mutation = tools.get(name)?.command?.mutation === true;
        return writesOnly ? mutation : all || !mutation;
      },
      async list() {
        const response = await dispatch("tools/list");
        const body = response.ok ? await response.json() : undefined;
        if (!body?.result) throw new Error("Effect MCP tool listing failed");
        return { tools: body.result.tools };
      },
      async call(name, args) {
        // Do not copy an arbitrary, unknown legacy name into an internal HTTP header.
        if (!tools.has(name)) return toolFailure("Unknown or unauthorized tool");
        const response = await dispatch("tools/call", name, args);
        const body = response.ok ? await response.json() : undefined;
        if (!body?.result) return failedRequest;
        const { content, isError, structuredContent } = body.result;
        return {
          content,
          isError,
          ...(structuredContent === undefined ? {} : { structuredContent }),
        };
      },
    };
  };
  return { fetch, fetchStandard, legacyTools, dispose };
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

const runRepoView = Effect.fnUntraced(function* (...args: Parameters<typeof catalogInvocation>) {
  const { input, invoke } = catalogInvocation(...args);
  return yield* repoView(input).pipe(Effect.provide(repoViewClientLayer({ invoke })));
});
