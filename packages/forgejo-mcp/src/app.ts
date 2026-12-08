import {
  classifyInboundRequest,
  createMcpHandler,
  isJsonContentType,
  isLegacyRequest,
  isSpecType,
  WebStandardStreamableHTTPServerTransport,
  type AuthInfo,
  type Server,
} from "@modelcontextprotocol/server";
import type { connectForgejo } from "@wyattjoh/forgejo";
import { McpServer } from "effect/ai";
import type { McpConfig } from "./config";
import { createEffectTransport } from "./effect-transport";
import { AuthFailure, type AuthenticatedUser, type McpAuth } from "./auth";
import { declaresTasksInMeta, taskParams, type TaskStore } from "./tasks";
import { serveTaskRequest } from "./task-transport";
import { watchPrName } from "./watch";
import { createMcpServer, mutationToolNames, type LegacyToolHandlers } from "./tools";

/**
 * Whether a JSON-RPC body (single message or batch) calls one of the mutation tools.
 */
function callsMutation(body: unknown, mutations: Set<string>): boolean {
  return (Array.isArray(body) ? body : [body]).some((message) => {
    const call = message as { method?: unknown; params?: { name?: unknown } } | null;
    return (
      call?.method === "tools/call" &&
      typeof call.params?.name === "string" &&
      mutations.has(call.params.name)
    );
  });
}

export type ServerFactory = (
  config: McpConfig,
  user: AuthenticatedUser,
  signal: AbortSignal,
  tasks: TaskStore | undefined,
  legacyTools?: LegacyToolHandlers,
) => Server;

/**
 * Opt-in options for exercising authenticated Effect MCP alongside the shipping SDK path.
 */
export type McpAppOptions = {
  /** Serve only the repo_view tracer for modern requests. Legacy clients still use the SDK. */
  effectRepoView?: boolean;
  /** Opt into Effect for standard discovery and read-only tools. */
  effectStandardTools?: boolean;
  /** Exercise workflow_run through Effect MCP for authenticated modern single calls. */
  effectWorkflowDispatch?: boolean;
  /** Override Effect's Forgejo connection for tests. */
  connect?: typeof connectForgejo;
};

/** Fetch handler separated from the listening socket for protocol-level integration tests. */
export function createApp(
  config: McpConfig,
  auth: McpAuth,
  tasks?: TaskStore,
  serverFactory: ServerFactory = (options, user, signal, tasks, legacyTools) =>
    createMcpServer(options, user, signal, { tasks, legacyTools }),
  {
    effectRepoView = false,
    effectStandardTools = false,
    effectWorkflowDispatch = false,
    connect,
  }: McpAppOptions = {},
) {
  const effect =
    effectStandardTools || effectRepoView
      ? createEffectTransport(
          config,
          connect,
          effectStandardTools ? "standard" : "tracer",
          tasks !== undefined,
        )
      : undefined;
  const mutations = mutationToolNames(config);
  const workflowDispatch =
    effectWorkflowDispatch && mutations.has("workflow_run")
      ? createEffectTransport(config, connect, "workflow", false)
      : undefined;
  // No per-peer limit on /mcp: behind the Funnel sidecar every client shares one socket peer.
  // Verification is offline and the JWKS refetch has a cooldown; the one expensive step, the
  // Forgejo token exchange, is limited per user inside ClerkAuth.
  // The SDK owns modern exchanges by default, and compatible replies for requests outside
  // the opt-in Effect path. Keep its JSON mode for a single exchange per call.
  const modern = createMcpHandler(
    ({ authInfo, requestInfo }) =>
      serverFactory(
        config,
        authInfo!.extra!.user as AuthenticatedUser,
        requestInfo?.signal ?? new AbortController().signal,
        tasks,
      ),
    { legacy: "reject", responseMode: "json" },
  );
  // 2025-era clients keep the stateless JSON wiring they had before; the SDK's own legacy
  // fallback would answer them over SSE.
  const legacy = async (request: Request, user: AuthenticatedUser, authInfo: AuthInfo) => {
    const server = serverFactory(
      config,
      user,
      request.signal,
      tasks,
      effectStandardTools ? effect?.legacyTools(user, request.signal) : undefined,
    );
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    try {
      await server.connect(transport);
      return await transport.handleRequest(request, { authInfo });
    } finally {
      await server.close();
    }
  };
  const fetch = async (request: Request): Promise<Response> => {
    const signal = request.signal;
    const url = new URL(request.url);
    if (
      url.host !== new URL(config.publicUrl).host ||
      (request.headers.get("host") &&
        request.headers.get("host") !== new URL(config.publicUrl).host)
    )
      return new Response("Invalid Host", { status: 421 });
    const origin = request.headers.get("origin");
    if (origin && !config.allowedOrigins.includes(origin))
      return new Response("Origin not allowed", { status: 403 });
    const respond = (response: Response) => {
      const headers = new Headers(response.headers);
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Cache-Control", "no-store");
      if (origin) {
        headers.set("Access-Control-Allow-Origin", origin);
        headers.set("Vary", "Origin");
        headers.set("Access-Control-Expose-Headers", "WWW-Authenticate, MCP-Protocol-Version");
      }
      return new Response(response.body, { status: response.status, headers });
    };
    if (request.method === "OPTIONS")
      return respond(
        new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers":
              "Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name",
          },
        }),
      );
    if (url.pathname === "/healthz") return respond(Response.json({ status: "ok" }));
    let parsedBody: unknown;
    if (request.method === "POST") {
      // Reading the bounded body here also protects the SDK's JSON parser.
      const reader = request.body?.getReader();
      let size = 0;
      const chunks: Uint8Array[] = [];
      if (reader) {
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          size += next.value.byteLength;
          if (size > 1024 * 1024) {
            await reader.cancel();
            return respond(new Response("Request too large", { status: 413 }));
          }
          chunks.push(next.value);
        }
      }
      const body = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
      }
      request = new Request(request, { method: "POST", body, signal: request.signal });
      try {
        parsedBody = JSON.parse(new TextDecoder().decode(body));
      } catch {
        // The protocol handler still owns the parse error response.
      }
    }
    const authResponse = await auth.handle(request);
    if (authResponse) return respond(authResponse);
    if (url.pathname !== "/mcp") return respond(new Response("Not found", { status: 404 }));
    const write = callsMutation(parsedBody, mutations);
    let user;
    try {
      user = await auth.authenticate(request, { write });
    } catch (error) {
      return respond(
        auth.challenge(error instanceof AuthFailure ? error : new AuthFailure("server_error")),
      );
    }
    if (request.method !== "POST")
      return respond(
        new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } }),
      );
    const isLegacy = await isLegacyRequest(request, parsedBody);
    if (workflowDispatch && write && !isLegacy && isModernWorkflowDispatch(request, parsedBody))
      return respond(await workflowDispatch.fetch(request, user, signal));
    if (effect && !isLegacy && !(workflowDispatch && write)) {
      if (!effectStandardTools) return respond(await effect.fetch(request, user, signal));
      const admission = standardModernRequest(request, parsedBody, mutations, tasks !== undefined);
      if (tasks && admission?.kind === "task") {
        return respond(await serveTaskRequest(config, connect, user, signal, tasks, admission));
      }
      if (admission?.kind === "standard") {
        return respond(await effect.fetchStandard(request, user, signal, admission));
      }
    }
    const authInfo: AuthInfo = {
      token: request.headers.get("authorization")!.replace(/^Bearer /i, ""),
      clientId: user.clientId,
      scopes: user.scopes,
      extra: { user },
    };
    return respond(
      isLegacy ? await legacy(request, user, authInfo) : await modern.fetch(request, { authInfo }),
    );
  };
  return Object.assign(fetch, {
    dispose: async () => {
      await Promise.all([modern.close(), effect?.dispose(), workflowDispatch?.dispose()]);
    },
  });
}

// Admit only the guarded modern single call; never fall back after handing it to Effect.
function isModernWorkflowDispatch(request: Request, body: unknown): boolean {
  const protocolVersionHeader = request.headers.get("mcp-protocol-version");
  const mcpMethodHeader = request.headers.get("mcp-method");
  const mcpNameHeader = request.headers.get("mcp-name");
  if (
    !isJsonContentType(request.headers.get("content-type") ?? undefined) ||
    protocolVersionHeader !== "2026-07-28" ||
    mcpMethodHeader !== "tools/call" ||
    mcpNameHeader !== "workflow_run"
  )
    return false;
  const route = classifyInboundRequest({
    httpMethod: request.method,
    protocolVersionHeader,
    mcpMethodHeader,
    mcpNameHeader,
    body,
  });
  return (
    route.kind === "modern" &&
    route.messageKind === "request" &&
    route.message.method === mcpMethodHeader &&
    route.message.params?.name === mcpNameHeader &&
    isSpecType.CallToolRequest(route.message) &&
    !("inputResponses" in route.message.params || "requestState" in route.message.params)
  );
}

// SEP-2243 names can be plain text or a canonical UTF-8 Base64 sentinel.
function decodeRoutingName(header: string | undefined): string | undefined {
  if (!header?.startsWith("=?base64?") || !header.endsWith("?=")) return header;
  const encoded = header.slice(9, -2);
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded) return;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/** Leave rejected modern envelopes with the SDK so its exact HTTP and RPC errors survive. */
function standardModernRequest(
  request: Request,
  body: unknown,
  mutations: Set<string>,
  hasTasks: boolean,
) {
  if (!isJsonContentType(request.headers.get("content-type") ?? undefined)) return;
  const protocolVersionHeader = request.headers.get("mcp-protocol-version") ?? undefined;
  const mcpMethodHeader = request.headers.get("mcp-method") ?? undefined;
  const mcpNameHeader = request.headers.get("mcp-name") ?? undefined;
  if (protocolVersionHeader !== "2026-07-28" || !mcpMethodHeader) return;
  const route = classifyInboundRequest({
    httpMethod: request.method,
    protocolVersionHeader,
    mcpMethodHeader,
    ...(mcpNameHeader === undefined ? {} : { mcpNameHeader }),
    body,
  });
  if (
    route.kind !== "modern" ||
    route.messageKind !== "request" ||
    mcpMethodHeader !== route.message.method
  )
    return;
  const { id, method, params } = route.message;
  const declaresTasks = declaresTasksInMeta(params?._meta);
  if (hasTasks && (method === "tasks/get" || method === "tasks/cancel")) {
    const parsed = taskParams.safeParse(params);
    if (!parsed.success || parsed.data.taskId !== decodeRoutingName(mcpNameHeader)) return;
    return { kind: "task", id, method, declaresTasks, taskId: parsed.data.taskId } as const;
  }
  let normalizedNameHeader: string | undefined;
  if (method === "tools/call") {
    const name = params?.name;
    if (
      typeof name !== "string" ||
      mcpNameHeader === undefined ||
      name !== decodeRoutingName(mcpNameHeader) ||
      mutations.has(name) ||
      !isSpecType.CallToolRequest(route.message)
    )
      return;
    // Preserve the SDK's continuation error rather than treating a retry as a new call.
    if (params?.requestState !== undefined || params?.inputResponses !== undefined) return;
    if (hasTasks && name === watchPrName) {
      const args = route.message.params.arguments ?? {};
      return { kind: "task", id, method, declaresTasks, args } as const;
    }
    if (McpServer.decodeNameHeader(mcpNameHeader) !== name) {
      // Re-encode the SDK-validated name for the internal hop (e.g. UTF-8 BOM or Latin-1).
      normalizedNameHeader = `=?base64?${Buffer.from(name, "utf8").toString("base64")}?=`;
      if (McpServer.decodeNameHeader(normalizedNameHeader) !== name) return;
    }
  } else if (method === "tools/list") {
    // The SDK currently ignores cursors; Effect rejects them.
    if (params?.cursor !== undefined) return;
  } else if (method !== "server/discover") return;
  return { kind: "standard" as const, method, normalizedNameHeader, declaresTasks };
}
