import {
  createMcpHandler,
  isLegacyRequest,
  WebStandardStreamableHTTPServerTransport,
  type AuthInfo,
  type Server,
} from "@modelcontextprotocol/server";
import type { McpConfig } from "./config";
import { AuthFailure, type AuthenticatedUser, type McpAuth } from "./auth";
import type { EventsExtension } from "@modelcontextprotocol/server/ext/events";
import type { ForgejoEvents } from "./events";
import type { TaskStore } from "./tasks";
import { createMcpServer, mutationToolNames } from "./tools";
import { webhookBodyLimit, webhookPath } from "./webhook";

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

/** Reads a request body, giving up with undefined once it passes `limit` bytes. */
async function readBody(
  request: Request,
  limit: number,
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const reader = request.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader) {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return undefined;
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
  return body;
}

export type ServerFactory = (
  config: McpConfig,
  user: AuthenticatedUser,
  signal: AbortSignal,
  tasks: TaskStore | undefined,
  events: EventsExtension | undefined,
) => Server;

/** Fetch handler separated from the listening socket for protocol-level integration tests. */
export function createApp(
  config: McpConfig,
  auth: McpAuth,
  tasks?: TaskStore,
  serverFactory: ServerFactory = (options, user, signal, tasks, events) =>
    createMcpServer(options, user, signal, { tasks, events }),
  events?: ForgejoEvents,
) {
  const mutations = mutationToolNames(config);
  // No per-peer limit on /mcp: behind the Funnel sidecar every client shares one socket peer.
  // Verification is offline and the JWKS refetch has a cooldown; the one expensive step, the
  // Forgejo token exchange, is limited per user inside ClerkAuth.
  // 2026-07-28 traffic goes through the SDK entry, which builds a fresh server per request and
  // owns discovery, envelope and routing-header validation. JSON responses keep each call a
  // single exchange; only events/stream is answered over SSE.
  const modern = createMcpHandler(
    ({ authInfo, requestInfo }) =>
      serverFactory(
        config,
        authInfo!.extra!.user as AuthenticatedUser,
        requestInfo?.signal ?? new AbortController().signal,
        tasks,
        events?.extension,
      ),
    { legacy: "reject", responseMode: "json" },
  );
  // 2025-era clients keep the stateless JSON wiring they had before; the SDK's own legacy
  // fallback would answer them over SSE.
  const legacy = async (request: Request, user: AuthenticatedUser, authInfo: AuthInfo) => {
    const server = serverFactory(config, user, request.signal, tasks, undefined);
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    try {
      await server.connect(transport);
      return await transport.handleRequest(request, { authInfo });
    } finally {
      await server.close();
    }
  };
  return async (request: Request): Promise<Response> => {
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
    // Forgejo authenticates with the webhook signature rather than a bearer token.
    if (events && url.pathname === webhookPath) {
      if (request.method !== "POST")
        return respond(
          new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } }),
        );
      const body = await readBody(request, webhookBodyLimit);
      return respond(
        body
          ? events.receive(request.headers, body)
          : new Response("Request too large", { status: 413 }),
      );
    }
    let write = false;
    if (request.method === "POST") {
      // Reading the bounded body here also protects the SDK's JSON parser.
      const body = await readBody(request, 1024 * 1024);
      if (!body) return respond(new Response("Request too large", { status: 413 }));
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
    const authInfo: AuthInfo = {
      token: request.headers.get("authorization")!.replace(/^Bearer /i, ""),
      clientId: user.clientId,
      scopes: user.scopes,
      extra: { user },
    };
    if (await isLegacyRequest(request)) return respond(await legacy(request, user, authInfo));
    if (!events) return respond(await modern.fetch(request, { authInfo }));
    const ended = new AbortController();
    const original = request;
    const streamed = new Request(request, {
      signal: AbortSignal.any([request.signal, ended.signal, events.signal]),
    });
    return respond(
      await events.serve(
        {
          user,
          refresh: () => auth.authenticate(original, { write: false }),
          close: () => ended.abort(),
        },
        () => modern.fetch(streamed, { authInfo }),
      ),
    );
  };
}
