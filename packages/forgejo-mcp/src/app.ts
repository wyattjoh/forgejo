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
import { Effect, Schema, SchemaGetter, SchemaIssue } from "effect";
import { McpServer } from "effect/ai";
import type { McpConfig } from "./config";
import { createEffectTransport } from "./effect-transport";
import { AuthFailure, type AuthenticatedUser, type McpAuth } from "./auth";
import { declaresTasksInMeta, taskParams, type TaskStore } from "./tasks";
import { commandIO, decodeCommandInput } from "@wyattjoh/forgejo/internal/effect-read";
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

/**
 * Builds a per-request SDK server for legacy framing or modern compatibility handling.
 * @param config Deployment configuration and policy.
 * @param user The admitted request identity and Forgejo credential.
 * @param signal Cancellation for the current HTTP request.
 * @param tasks Enables watch and Tasks operations when a store is supplied.
 * @param legacyTools Standard Effect tool operations; forward this delegate to
 *   {@link createMcpServer} when customizing the SDK compatibility factory.
 * @returns The SDK server for this request.
 */
export type ServerFactory = (
  config: McpConfig,
  user: AuthenticatedUser,
  signal: AbortSignal,
  tasks: TaskStore | undefined,
  legacyTools?: LegacyToolHandlers,
) => Server;

/**
 * Optional dependencies for the MCP HTTP handler.
 */
export type McpAppOptions = {
  /**
   * Overrides the shared Forgejo connection for protocol integration tests.
   */
  connect?: typeof connectForgejo;
};

/**
 * Creates the authenticated MCP fetch handler and its disposal boundary.
 * @param config Deployment configuration and policy.
 * @param auth OAuth resource server and authentication.
 * @param tasks Enables watch and Tasks operations when a store is supplied.
 * @param serverFactory Optional SDK server factory for compatibility requests.
 * @param options Optional dependencies.
 * @returns The fetch handler with a dispose method for shutdown.
 */
export function createApp(
  config: McpConfig,
  auth: McpAuth,
  tasks?: TaskStore,
  serverFactory: ServerFactory = (config, user, signal, tasks, legacyTools) =>
    createMcpServer(config, user, signal, { tasks, legacyTools, connect }),
  { connect }: McpAppOptions = {},
) {
  const effect = createEffectTransport(config, connect, tasks !== undefined);
  const mutations = mutationToolNames(config);
  // No per-peer limit on /mcp: behind the Funnel sidecar every client shares one socket peer.
  // Verification is offline and the JWKS refetch has a cooldown; the one expensive step, the
  // Forgejo token exchange, is limited per user inside ClerkAuth.
  // Requests outside Effect's admission keep the SDK's exact wire errors and JSON framing.
  const modern = createMcpHandler(
    ({ authInfo, requestInfo }) => {
      const user = authInfo!.extra!.user as AuthenticatedUser;
      const signal = requestInfo?.signal ?? new AbortController().signal;
      return serverFactory(config, user, signal, tasks, effect.legacyTools(user, signal));
    },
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
      effect.legacyTools(user, request.signal),
    );
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    try {
      await server.connect(transport);
      return await transport.handleRequest(request, { authInfo });
    } finally {
      await server.close();
    }
  };
  // The admitted transport owns the request signal and its wire cancellation response.
  const serve = Effect.fn("mcp.serve")(function* (request: Request) {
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
          const next = yield* commandIO(() => reader.read());
          if (next.done) break;
          size += next.value.byteLength;
          if (size > 1024 * 1024) {
            yield* commandIO(() => reader.cancel());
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
    const authResponse = yield* commandIO(() => auth.handle(request));
    if (authResponse) return respond(authResponse);
    if (url.pathname !== "/mcp") return respond(new Response("Not found", { status: 404 }));
    const write = callsMutation(parsedBody, mutations);
    const authenticated = yield* Effect.result(
      commandIO(() => auth.authenticate(request, { write })),
    );
    if (authenticated._tag === "Failure") {
      const error = authenticated.failure;
      return respond(
        auth.challenge(error instanceof AuthFailure ? error : new AuthFailure("server_error")),
      );
    }
    const user = authenticated.success;
    if (request.method !== "POST")
      return respond(
        new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } }),
      );
    const isLegacy = yield* commandIO(() => isLegacyRequest(request, parsedBody));
    if (!isLegacy) {
      const admission = standardModernRequest(request, parsedBody, tasks !== undefined);
      if (tasks && admission?.kind === "task")
        return respond(
          yield* commandIO(() => serveTaskRequest(config, connect, user, signal, tasks, admission)),
        );
      if (admission?.kind === "standard")
        return respond(
          yield* commandIO(() => effect.fetchStandard(request, user, signal, admission)),
        );
    }
    const authInfo: AuthInfo = {
      token: request.headers.get("authorization")!.replace(/^Bearer /i, ""),
      clientId: user.clientId,
      scopes: user.scopes,
      extra: { user },
    };
    return respond(
      yield* commandIO(() =>
        isLegacy ? legacy(request, user, authInfo) : modern.fetch(request, { authInfo }),
      ),
    );
  });
  return Object.assign((request: Request) => Effect.runPromise(serve(request)), {
    dispose: () =>
      Effect.runPromise(
        Effect.all([commandIO(() => modern.close()), commandIO(effect.dispose)], {
          concurrency: "unbounded",
          discard: true,
        }),
      ),
  });
}

// SEP-2243 names can be plain text or a canonical UTF-8 Base64 sentinel.
const isEncodedName = Schema.is(Schema.TemplateLiteral(["=?base64?", Schema.String, "?="]));
const canonicalBase64 = Schema.String.check(
  Schema.makeFilter((encoded) => Buffer.from(encoded, "base64").toString("base64") === encoded, {
    expected: "canonical Base64",
  }),
);
const encodedName = canonicalBase64.pipe(
  Schema.decodeTo(Schema.String, {
    decode: SchemaGetter.transformEffect((encoded) =>
      Effect.try({
        try: () => new TextDecoder("utf-8", { fatal: true }).decode(Buffer.from(encoded, "base64")),
        catch: () => new SchemaIssue.InvalidValue({ message: "Invalid UTF-8" }),
      }),
    ),
    encode: SchemaGetter.transform((decoded) => Buffer.from(decoded, "utf8").toString("base64")),
  }),
);
const decodeEncodedName = Schema.decodeUnknownResult(
  Schema.TemplateLiteralParser(["=?base64?", encodedName, "?="]),
);

function decodeRoutingName(header: string | undefined): string | undefined {
  if (!isEncodedName(header)) return header;
  const decoded = decodeEncodedName(header);
  if (decoded._tag === "Success") return decoded.success[1];
}

/** Leave rejected modern envelopes with the SDK so its exact HTTP and RPC errors survive. */
function standardModernRequest(request: Request, body: unknown, hasTasks: boolean) {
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
    const parsed = decodeCommandInput(taskParams, params);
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
      !isSpecType.CallToolRequest(route.message)
    )
      return;
    // Preserve the SDK's continuation handling before delegating any admitted call.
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
