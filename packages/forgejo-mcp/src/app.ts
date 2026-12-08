import {
  createMcpHandler,
  isLegacyRequest,
  WebStandardStreamableHTTPServerTransport,
  type AuthInfo,
  type Server,
} from "@modelcontextprotocol/server";
import type { connectForgejo } from "@wyattjoh/forgejo";
import type { McpConfig } from "./config";
import { createEffectTransport } from "./effect-transport";
import { AuthFailure, type AuthenticatedUser, type McpAuth } from "./auth";
import type { TaskStore } from "./tasks";
import { createMcpServer, mutationToolNames } from "./tools";

/**
 * Whether a JSON-RPC body (single message or batch) calls one of the mutation tools.
 */
function callsMutation(body: Uint8Array, mutations: Set<string>): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return false;
  }
  return (Array.isArray(parsed) ? parsed : [parsed]).some((message) => {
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
) => Server;

/** Opt-in options for exercising the authenticated Effect MCP tracer alongside the SDK. */
export type McpAppOptions = {
  /** Serve only the repo_view tracer for modern requests. Legacy clients still use the SDK. */
  effectRepoView?: boolean;
  /** Override the tracer's Forgejo connection for tests. */
  connect?: typeof connectForgejo;
};

/** Fetch handler separated from the listening socket for protocol-level integration tests. */
export function createApp(
  config: McpConfig,
  auth: McpAuth,
  tasks?: TaskStore,
  serverFactory: ServerFactory = (options, user, signal, tasks) =>
    createMcpServer(options, user, signal, { tasks }),
  { effectRepoView = false, connect }: McpAppOptions = {},
) {
  const effect = effectRepoView ? createEffectTransport(config, connect) : undefined;
  const mutations = mutationToolNames(config);
  // No per-peer limit on /mcp: behind the Funnel sidecar every client shares one socket peer.
  // Verification is offline and the JWKS refetch has a cooldown; the one expensive step, the
  // Forgejo token exchange, is limited per user inside ClerkAuth.
  // 2026-07-28 traffic goes through the SDK entry, which builds a fresh server per request and
  // owns discovery, envelope and routing-header validation. JSON responses keep each call a
  // single exchange.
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
    const server = serverFactory(config, user, request.signal, tasks);
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    try {
      await server.connect(transport);
      return await transport.handleRequest(request, { authInfo });
    } finally {
      await server.close();
    }
  };
  return async (request: Request): Promise<Response> => {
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
    let write = false;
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
      write = callsMutation(body, mutations);
    }
    const authResponse = await auth.handle(request);
    if (authResponse) return respond(authResponse);
    if (url.pathname !== "/mcp") return respond(new Response("Not found", { status: 404 }));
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
    const isLegacy = await isLegacyRequest(request);
    if (effect && !isLegacy) return respond(await effect(request, user, signal));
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
}
