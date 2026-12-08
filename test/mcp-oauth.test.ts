import { afterEach, expect, setSystemTime, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { exportJWK, generateKeyPair, jwtVerify, createLocalJWKSet, SignJWT, type JWK } from "jose";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { FetchLike, Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { connectForgejo, type FetchAdapter, type CommandOutcome } from "@wyattjoh/forgejo";
import { selectedOperations } from "../packages/forgejo/src/generated/operation-types";
import {
  ClerkAuth,
  TaskDatabase,
  createApp,
  createMcpServer,
  forgejoScopes,
  mcpCatalog,
  readConfig,
  type McpConfig,
} from "@wyattjoh/forgejo-mcp";

const stores: TaskDatabase[] = [];
const apps = new Set<ReturnType<typeof createApp>>();
const directories: string[] = [];
afterEach(async () => {
  await Promise.all(Array.from(apps, (app) => app.dispose()));
  apps.clear();
  for (const store of stores.splice(0)) store.close();
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});

const fapi = "https://clerk.example";
const config: McpConfig = {
  forgejoHost: "https://forgejo.example",
  publicUrl: "https://mcp.example",
  clerkFrontendApi: fapi,
  clerkPublishableKey: `pk_test_${Buffer.from("clerk.example$").toString("base64")}`,
  forgejoExchangeClientId: "mcp-exchange-client",
  forgejoExchangeClientSecret: "mcp-exchange-secret",
  forgejoExchangeSource: "clerk",
  approvalKey: randomBytes(32).toString("base64"),
  encryptionKey: randomBytes(32).toString("base64"),
  databasePath: ":memory:",
  listenHost: "127.0.0.1",
  port: 3000,
  allowedOrigins: ["https://mcp.example"],
  allowedUsers: [],
  readOnly: false,
};
const resource = "https://mcp.example/mcp";
const forgejoResource = "https://forgejo.example/";
const readForgejoScopes = "read:repository read:issue read:user read:organization";
const writeForgejoScopes = `${readForgejoScopes} write:repository write:issue`;
// The deployment's Forgejo exchange policy scopes.
const policyScopes = writeForgejoScopes.split(" ");
const swagger = await Bun.file(new URL("../swagger.v1.json", import.meta.url)).text();
const keys = await generateKeyPair("RS256");
const jwk: JWK = {
  ...(await exportJWK(keys.publicKey)),
  kid: "ins_test",
  alg: "RS256",
  use: "sig",
};
const localJwks = createLocalJWKSet({ keys: [jwk] });
const users: Record<string, { id: number; login: string }> = {
  user_alice: { id: 1, login: "alice" },
  user_bob: { id: 2, login: "bob" },
  user_eve: { id: 3, login: "eve" },
};

type MintOptions = {
  sub?: string;
  scope?: string;
  aud?: string;
  iss?: string;
  typ?: string;
  exp?: number;
  iat?: number;
  nbf?: number;
  clientId?: string;
  key?: CryptoKey;
};
/** Clerk-shaped client access token (AT1), signed by the fixture instance key. */
function mint(options: MintOptions = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    scope: options.scope ?? "forgejo:read forgejo:write",
    client_id: options.clientId ?? "claude-dcr",
  })
    .setProtectedHeader({ alg: "RS256", typ: options.typ ?? "at+jwt", kid: "ins_test" })
    .setIssuer(options.iss ?? fapi)
    .setAudience(options.aud ?? resource)
    .setSubject(options.sub ?? "user_alice")
    .setIssuedAt(options.iat ?? now)
    .setNotBefore(options.nbf ?? now - 10)
    .setExpirationTime(options.exp ?? now + 600)
    .setJti(randomBytes(8).toString("hex"))
    .sign(options.key ?? keys.privateKey);
}

/** Repository file routes for the exploration tools, keyed by path and query. */
function exploreFixture(url: URL): Response | undefined {
  const base = "/api/v1/repos/alice/demo";
  const file = (path: string, content: Uint8Array | string) => ({
    name: path.split("/").at(-1),
    path,
    type: "file",
    size: typeof content === "string" ? content.length : content.byteLength,
    sha: `sha-${path}`,
    encoding: "base64",
    content: Buffer.from(content).toString("base64"),
  });
  const routes: Record<string, unknown> = {
    [`${base}/branches?page=1&limit=30`]: [{ name: "main", commit: { id: "c1" }, protected: true }],
    [`${base}/tags?page=1&limit=30`]: [{ name: "v1.0.0", commit: { sha: "c1" }, message: "" }],
    [`${base}/contents`]: [
      { name: "README.md", path: "README.md", type: "file", size: 18, sha: "r1" },
      { name: "src", path: "src", type: "dir", size: 0, sha: "tree-src" },
    ],
    [`${base}/contents/README.md?ref=v1.0.0`]: file("README.md", "one\ntwo\nthree\n"),
    [`${base}/contents/logo.png`]: file("logo.png", new Uint8Array([137, 80, 78, 71, 0, 1])),
    [`${base}/contents/src?ref=main`]: [
      { name: "lib", path: "src/lib", type: "dir", size: 0, sha: "tree-lib" },
    ],
    [`${base}/git/trees/main?recursive=true&page=1&per_page=1000`]: {
      sha: "tree-root",
      tree: [
        { path: "README.md", type: "blob", mode: "100644", size: 18 },
        { path: "src", type: "tree", mode: "040000" },
        { path: "src/link", type: "blob", mode: "120000", size: 4 },
      ],
      total_count: 3,
    },
    [`${base}/git/trees/tree-lib?recursive=true&page=1&per_page=1000`]: {
      sha: "tree-lib",
      tree: [{ path: "index.ts", type: "blob", mode: "100644", size: 5 }],
      total_count: 1,
    },
  };
  const key = `${url.pathname}${url.search}`;
  if (key in routes) return Response.json(routes[key]);
  if (url.pathname.startsWith(`${base}/contents/`))
    return Response.json({ message: "file not found" }, { status: 404 });
  return undefined;
}

/** Pull request 7 of alice/demo and the combined statuses of each commit, editable by a test. */
function ciFixture() {
  const ci = {
    head: "c0ffee1",
    base: "main",
    /** Fails every CI read, as an unreachable or erroring Forgejo would. */
    down: false,
    /** The base branch's protection as Forgejo reports it on the branch; undefined is unprotected. */
    protection: undefined as
      | { enable_status_check: boolean; status_check_contexts: string[] }
      | undefined,
    statuses: {} as Record<
      string,
      { context: string; status: string; description?: string; target_url?: string }[]
    >,
  };
  const route = (url: URL): Response | undefined => {
    const base = "/api/v1/repos/alice/demo";
    if (ci.down && url.pathname.startsWith(base))
      return Response.json({ message: "internal error" }, { status: 500 });
    if (url.pathname === `${base}/pulls/7`)
      return Response.json({
        id: 70,
        number: 7,
        title: "Watch me",
        state: "open",
        html_url: "https://forgejo.example/alice/demo/pulls/7",
        head: { ref: "feature", sha: ci.head },
        base: { ref: ci.base, sha: "base-sha" },
      });
    if (url.pathname === `${base}/branches/${ci.base}`)
      return Response.json({
        name: ci.base,
        commit: { id: "base-sha" },
        protected: Boolean(ci.protection),
        enable_status_check: false,
        status_check_contexts: [],
        ...ci.protection,
      });
    if (url.pathname === `${base}/pulls/404`)
      return Response.json({ message: "pull request not found" }, { status: 404 });
    const status = url.pathname.match(/^\/api\/v1\/repos\/alice\/demo\/commits\/([^/]+)\/status$/);
    if (status) {
      const all = ci.statuses[decodeURIComponent(status[1]!)] ?? [];
      // Forgejo caps a page at 50 and reports only that page in the body.
      const size = Math.min(Number(url.searchParams.get("limit") ?? 30), 50),
        page = Number(url.searchParams.get("page") ?? 1);
      const statuses = all.slice((page - 1) * size, page * size);
      return Response.json({
        state: statuses.length ? "pending" : "",
        sha: status[1],
        total_count: statuses.length,
        statuses: statuses.map((item, id) => ({ id, description: "", target_url: "", ...item })),
      });
    }
    return undefined;
  };
  return { ci, route };
}

function fakeUpstream(settingsWithDefaults: McpConfig, issues?: string) {
  const { ci, route: ciRoute } = ciFixture();
  const state = {
    exchanges: 0,
    writes: 0,
    jwksFetches: 0,
    jwksDown: false,
    exchangeDelay: 0,
    exchangeReply: undefined as (() => Response) | undefined,
    expiresIn: 300 as unknown,
    identityReply: undefined as (() => Response) | undefined,
    exchangeBodies: [] as URLSearchParams[],
    exchangeAuthorizations: [] as string[],
    issued: new Map<string, { user: { id: number; login: string }; scopes: string[] }>(),
    revoked: new Set<string>(),
    forgejoAuthorizations: [] as string[],
    beforeRepoRead: undefined as
      | ((login: string, signal: AbortSignal | undefined) => Promise<void>)
      | undefined,
  };
  /** Resolves a token the fixture Forgejo issued at its exchange grant; Forgejo accepts nothing else. */
  const forgejoUser = (init: RequestInit | undefined) => {
    const header = new Headers(init?.headers).get("authorization") ?? "";
    state.forgejoAuthorizations.push(header);
    // The core client sends "token <value>"; Forgejo accepts either scheme for the same token.
    return state.issued.get(header.replace(/^(?:Bearer|token) /i, ""));
  };
  const fetchAdapter: FetchAdapter = async (input, init) => {
    const url = String(input);
    if (url === `${fapi}/.well-known/jwks.json`) {
      state.jwksFetches++;
      if (state.jwksDown) throw new TypeError("fetch failed");
      return Response.json({ keys: [jwk] });
    }
    if (url === `${fapi}/.well-known/oauth-authorization-server`)
      return Response.json({
        issuer: fapi,
        authorization_endpoint: `${fapi}/oauth/authorize`,
        token_endpoint: `${fapi}/oauth/token`,
        registration_endpoint: `${fapi}/oauth/register`,
        response_types_supported: ["code"],
        code_challenge_methods_supported: ["S256"],
        grant_types_supported: [
          "authorization_code",
          "refresh_token",
          "urn:ietf:params:oauth:grant-type:token-exchange",
        ],
      });
    if (url === `${fapi}/oauth/register`)
      return Response.json(
        { ...JSON.parse(String(init?.body)), client_id: "claude-dcr" },
        { status: 201 },
      );
    if (url === `${settingsWithDefaults.forgejoHost}/login/oauth/access_token`) {
      state.exchanges++;
      if (state.exchangeDelay) await Bun.sleep(state.exchangeDelay);
      // The patched Forgejo grant's wire contract, exactly.
      expect(init?.method).toBe("POST");
      expect(init?.redirect).toBe("error");
      const headers = new Headers(init?.headers);
      expect(headers.get("content-type")).toBe("application/x-www-form-urlencoded");
      // Forgejo form-decodes Basic credentials on this grant (RFC 6749 §2.3.1).
      const authorization = headers.get("authorization") ?? "";
      state.exchangeAuthorizations.push(authorization);
      expect(authorization).toStartWith("Basic ");
      const [id, secret] = atob(authorization.slice("Basic ".length))
        .split(":")
        .map((part) => new URLSearchParams(`v=${part}`).get("v"));
      expect([id, secret]).toEqual([
        settingsWithDefaults.forgejoExchangeClientId,
        settingsWithDefaults.forgejoExchangeClientSecret,
      ]);
      const body = new URLSearchParams(String(init?.body));
      state.exchangeBodies.push(body);
      expect([...body.keys()].sort()).toEqual([
        "auth_source",
        "grant_type",
        "requested_token_type",
        "resource",
        "scope",
        "subject_token",
        "subject_token_type",
      ]);
      expect(body.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:token-exchange");
      expect(body.get("auth_source")).toBe("clerk");
      expect(body.get("subject_token_type")).toBe("urn:ietf:params:oauth:token-type:access_token");
      expect(body.get("requested_token_type")).toBe(
        "urn:ietf:params:oauth:token-type:access_token",
      );
      expect(body.get("resource")).toBe(new URL(settingsWithDefaults.forgejoHost).href);
      const subject = body.get("subject_token")!;
      if (state.exchangeReply) return state.exchangeReply();
      if (state.revoked.has(subject))
        return Response.json(
          {
            error: "invalid_request",
            error_reason: "subject_token_invalid",
            error_description: "subject token rejected",
          },
          { status: 400 },
        );
      // The jwt policy: Clerk issuer and keys, at+jwt, and the MCP resource as audience,
      // with the patch's 30 s allowance for iat and nbf ahead of its clock.
      const { payload } = await jwtVerify(subject, localJwks, {
        issuer: fapi,
        audience: new URL("/mcp", settingsWithDefaults.publicUrl).href,
        typ: "at+jwt",
        clockTolerance: 30,
      });
      const user = users[String(payload.sub)];
      if (!user)
        return Response.json(
          {
            error: "invalid_request",
            error_reason: "subject_not_linked",
            error_description: "linked active user required",
          },
          { status: 400 },
        );
      const requested = body.get("scope")!.split(" ");
      if (requested.some((scope) => !policyScopes.includes(scope)))
        return Response.json({ error: "invalid_scope" }, { status: 400 });
      const issued = `forgejo-${randomBytes(8).toString("hex")}`;
      state.issued.set(issued, { user, scopes: requested });
      return Response.json({
        access_token: issued,
        token_type: "Bearer",
        issued_token_type: "urn:ietf:params:oauth:token-type:access_token",
        expires_in: state.expiresIn,
        scope: requested.join(" "),
      });
    }
    if (url.endsWith("/api/v1/version")) return Response.json({ version: "16.0.5" });
    if (url.endsWith("/swagger.v1.json")) return new Response(swagger);
    const caller = forgejoUser(init);
    if (!caller?.user) return Response.json({ message: "token is required" }, { status: 401 });
    if (url.endsWith("/api/v1/user")) return state.identityReply?.() ?? Response.json(caller.user);
    if (url.endsWith("/api/v1/repos/alice/demo")) {
      await state.beforeRepoRead?.(caller.user.login, init?.signal ?? undefined);
      return Response.json({
        id: 1,
        name: "demo",
        full_name: "alice/demo",
        owner: { login: "alice" },
        html_url: "https://forgejo.example/alice/demo",
        clone_url: "https://forgejo.example/alice/demo.git",
        ssh_url: "git@forgejo.example:alice/demo.git",
        private: false,
        archived: false,
        default_branch: "main",
        permissions: { admin: true, push: true, pull: true },
        has_issues: true,
      });
    }
    if (url.endsWith("/api/v1/repos/alice/demo/issues") && init?.method === "POST") {
      if (!caller.scopes.includes("write:issue"))
        return Response.json({ message: "token does not have required scope" }, { status: 403 });
      state.writes++;
      if (issues) return fetch(new URL(new URL(url).pathname, issues), init);
      return Response.json(
        {
          id: 7,
          number: 7,
          title: JSON.parse(String(init.body)).title,
          state: "open",
          html_url: "https://forgejo.example/alice/demo/issues/7",
          labels: [],
          user: { login: caller.user.login },
        },
        { status: 201 },
      );
    }
    const explored = exploreFixture(new URL(url)) ?? ciRoute(new URL(url));
    if (explored) return explored;
    throw new Error(`Unexpected fixture URL ${init?.method ?? "GET"} ${url}`);
  };
  return { ci, fetchAdapter, state };
}

function fixture(
  settings: Partial<McpConfig> = {},
  databasePath = ":memory:",
  upstream?: {
    workflow?: string;
    issues?: string;
    sdkConnect?: typeof connectForgejo;
    wrapClient?: (
      client: Awaited<ReturnType<typeof connectForgejo>>,
    ) => Awaited<ReturnType<typeof connectForgejo>>;
  },
) {
  const settingsWithDefaults = { ...config, ...settings };
  const store = new TaskDatabase(databasePath, settingsWithDefaults.encryptionKey);
  stores.push(store);
  const { ci, fetchAdapter, state } = fakeUpstream(settingsWithDefaults, upstream?.issues);
  const clerk = new ClerkAuth(settingsWithDefaults, fetchAdapter);
  const connect: typeof connectForgejo = (args) =>
    connectForgejo({
      ...args,
      fetch: (input, init) => {
        const url = new URL(String(input));
        if (upstream?.workflow && url.pathname.endsWith("/dispatches"))
          return fetch(new URL(url.pathname, upstream.workflow), init);
        return fetchAdapter(input, init);
      },
    });
  let sdkServers = 0;
  let effectConnections = 0;
  const connectEffect: typeof connectForgejo = async (args) => {
    effectConnections++;
    const client = await connect(args);
    return upstream?.wrapClient?.(client) ?? client;
  };
  const app = createApp(
    settingsWithDefaults,
    clerk,
    store.tasks,
    (options, user, signal, tasks, legacyTools) => {
      sdkServers++;
      return createMcpServer(options, user, signal, { tasks, connect, legacyTools });
    },
    { connect: connectEffect },
  );
  apps.add(app);
  // The public standalone SDK server is an independent read-only wire reference. Keep this
  // oracle in tests rather than providing a server-wide SDK mode in the deployed handler.
  const sdkRead = async (request: Request) => {
    const user = await clerk.authenticate(request, { write: false });
    const reference = createMcpHandler(
      () =>
        createMcpServer(settingsWithDefaults, user, request.signal, {
          tasks: store.tasks,
          connect: upstream?.sdkConnect ?? connect,
        }),
      { legacy: "reject", responseMode: "json" },
    );
    try {
      return await reference.fetch(request, {
        authInfo: {
          token: user.forgejoToken,
          clientId: user.clientId,
          scopes: user.scopes,
          extra: { user },
        },
      });
    } finally {
      await reference.close();
    }
  };
  const get = (path: string, headers: Record<string, string> = {}) =>
    app(new Request(`https://mcp.example${path}`, { headers }));
  const rpcResponse = (token: string, method: string, params: unknown = {}) =>
    app(
      new Request(resource, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "MCP-Protocol-Version": "2025-11-25",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
  const rpc = async (token: string, method: string, params: unknown = {}) => {
    const response = await rpcResponse(token, method, params);
    expect(response.status).toBe(200);
    return (await response.json()).result;
  };
  /** A 2026-07-28 request: per-request `_meta` envelope plus the SEP-2243 routing headers. */
  const modernRequest = (
    token: string,
    method: string,
    params?: Record<string, unknown>,
    capabilities?: Record<string, unknown>,
  ) => modernEnvelope(resource, token, method, params, capabilities);
  const modern = async (...args: Parameters<typeof modernRequest>) => {
    const response = await app(modernRequest(...args));
    return { status: response.status, body: await response.json() };
  };
  return {
    app,
    sdkServers: () => sdkServers,
    effectConnections: () => effectConnections,
    clerk,
    fetchAdapter,
    get,
    rpc,
    rpcResponse,
    state,
    modern,
    modernRequest,
    sdkRead,
    ci,
    store,
  };
}

function modernEnvelope(
  endpoint: string,
  token: string,
  method: string,
  params: Record<string, unknown> = {},
  capabilities: Record<string, unknown> = {},
): Request {
  const name =
    typeof params.name === "string"
      ? params.name
      : typeof params.taskId === "string"
        ? params.taskId
        : undefined;
  return new Request(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": method,
      ...(name ? { "Mcp-Name": name } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "modern-test", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": capabilities,
        },
      },
    }),
  });
}

test("standalone SDK sanitizes rendering failures without invoking the tool again", async () => {
  let invocations = 0;
  const f = fixture({}, ":memory:", {
    sdkConnect: async (options) => {
      const connected = await connectForgejo({ ...options, fetch: f.fetchAdapter });
      return {
        ...connected,
        invoke: async (...args) => {
          invocations++;
          return { ...(await connected.invoke(...args)), result: { total: 1n } };
        },
      };
    },
  });
  const response = await f.sdkRead(
    f.modernRequest(await mint(), "tools/call", {
      name: "repo_view",
      arguments: { repo: "alice/demo" },
    }),
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    jsonrpc: "2.0",
    id: 1,
    result: {
      isError: true,
      content: [
        {
          type: "text",
          text: "Forgejo request failed; reconnect if your authorization has expired.",
        },
      ],
    },
  });
  expect(invocations).toBe(1);
});

test("MCP advertises Clerk as its authorization server and serves no OAuth endpoints", async () => {
  const f = fixture();
  const challenge = await f.get("/mcp");
  expect(challenge.status).toBe(401);
  expect(challenge.headers.get("www-authenticate")).toBe(
    'Bearer resource_metadata="https://mcp.example/.well-known/oauth-protected-resource/mcp", scope="forgejo:read"',
  );
  for (const path of [
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-protected-resource/mcp",
  ])
    expect(await (await f.get(path)).json()).toEqual({
      resource,
      authorization_servers: [fapi],
      scopes_supported: ["forgejo:read", "forgejo:write"],
      bearer_methods_supported: ["header"],
    });
  for (const path of [
    "/oauth/authorize",
    "/oauth/token",
    "/oauth/register",
    "/.well-known/oauth-authorization-server",
  ])
    expect((await f.get(path)).status).toBe(404);
});

test("the MCP SDK discovers Clerk, then calls tools with a Clerk access token", async () => {
  const f = fixture();
  let tokens: OAuthTokens | undefined;
  let authorizationUrl: URL | undefined;
  let information: { client_id: string } | undefined;
  let codeVerifier = "";
  const provider: OAuthClientProvider = {
    redirectUrl: "http://127.0.0.1:4567/callback",
    clientMetadata: {
      client_name: "SDK integration test",
      redirect_uris: ["http://127.0.0.1:4567/callback"],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
    state: () => "sdk-state",
    clientInformation: () => information,
    saveClientInformation: (value) => {
      information = value as { client_id: string };
    },
    tokens: () => tokens,
    saveTokens: (value) => {
      tokens = value;
    },
    redirectToAuthorization: (value) => {
      authorizationUrl = value;
    },
    saveCodeVerifier: (value) => {
      codeVerifier = value;
    },
    codeVerifier: () => codeVerifier,
  };
  const fetchFn: FetchLike = (input, init) =>
    String(input).startsWith(config.publicUrl)
      ? f.app(new Request(input, init))
      : f.fetchAdapter(String(input), init);
  expect(await auth(provider, { serverUrl: resource, scope: "forgejo:read", fetchFn })).toBe(
    "REDIRECT",
  );
  expect(authorizationUrl?.origin).toBe(fapi);
  expect(authorizationUrl?.searchParams.get("resource")).toBe(resource);
  expect(authorizationUrl?.searchParams.get("scope")).toBe("forgejo:read");
  // Clerk completes the login; the client now holds a Clerk-issued token for this resource.
  tokens = { access_token: await mint({ scope: "forgejo:read" }), token_type: "Bearer" };
  const client = new Client({ name: "SDK integration test", version: "1.0.0" });
  try {
    const transport = new StreamableHTTPClientTransport(new URL(resource), {
      authProvider: provider,
      fetch: fetchFn,
    });
    // SDK 1.30 declares sessionId as string | undefined while Transport uses
    // an optional string, which disagrees under exactOptionalPropertyTypes.
    await client.connect(transport as Transport);
    const tools = (await client.listTools()).tools;
    const repoView = tools.find((tool) => tool.name === "repo_view");
    expect(repoView?.inputSchema).toMatchObject({
      type: "object",
      properties: {
        repo: { type: "string" },
        _approval: { type: "string" },
        _dry_run: { type: "boolean" },
      },
      additionalProperties: false,
    });
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.inputSchema.properties).not.toHaveProperty("host");
    }
    const result = await client.callTool({
      name: "repo_view",
      arguments: { repo: "alice/demo" },
    });
    expect(result.isError).toBe(false);
    expect(JSON.stringify(result)).toContain("alice/demo");
  } finally {
    await client.close();
  }
});

test("invalid client tokens get an invalid_token challenge", async () => {
  const f = fixture();
  const other = await generateKeyPair("RS256");
  const now = Math.floor(Date.now() / 1000);
  for (const token of [
    await mint({ aud: "https://other.example/mcp" }),
    await mint({ aud: forgejoResource }),
    await mint({ iss: "https://evil.example" }),
    await mint({ typ: "JWT" }),
    await mint({ exp: now - 120 }),
    await mint({ key: other.privateKey }),
    "not-a-jwt",
  ]) {
    const response = await f.rpcResponse(token, "tools/list");
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toStartWith('Bearer error="invalid_token"');
  }
  expect(f.state.exchanges).toBe(0);
  const malformed = await f.get("/mcp", { authorization: "Basic dXNlcjpwYXNz" });
  expect(malformed.status).toBe(401);
  expect(malformed.headers.get("www-authenticate")).toStartWith("Bearer resource_metadata=");
});

test("iat and nbf may lie 30 s ahead, as Forgejo allows, but exp gets no leeway", async () => {
  const f = fixture();
  const now = Math.floor(Date.now() / 1000);
  const ahead = await f.rpcResponse(await mint({ iat: now + 20, nbf: now + 20 }), "tools/list");
  expect(ahead.status).toBe(200);
  for (const token of [
    await mint({ iat: now + 60 }),
    await mint({ nbf: now + 60 }),
    await mint({ exp: now - 5 }),
  ]) {
    const response = await f.rpcResponse(token, "tools/list");
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toStartWith('Bearer error="invalid_token"');
  }
  expect(f.state.exchanges).toBe(1);
});

test("Forgejo only ever receives exchanged tokens, never the client's token", async () => {
  const f = fixture();
  const at1 = await mint({ scope: "forgejo:read" });
  const view = await f.rpc(at1, "tools/call", {
    name: "repo_view",
    arguments: { repo: "alice/demo" },
  });
  expect(view.structuredContent.status).toBe("success");
  expect(f.state.forgejoAuthorizations.length).toBeGreaterThan(0);
  expect(f.state.forgejoAuthorizations.some((header) => header.includes(at1))).toBe(false);
  // The fixture Forgejo, like the patched server, rejects a token whose audience is the MCP.
  const direct = await f.fetchAdapter("https://forgejo.example/api/v1/user", {
    headers: { Authorization: `Bearer ${at1}` },
  });
  expect(direct.status).toBe(401);
});

test("exchanged tokens are cached per client token and scope set, with one exchange in flight", async () => {
  const f = fixture();
  f.state.exchangeDelay = 20;
  const at1 = await mint();
  const request = () => new Request(resource, { headers: { Authorization: `Bearer ${at1}` } });
  const [first, second] = await Promise.all([
    f.clerk.authenticate(request(), { write: false }),
    f.clerk.authenticate(request(), { write: false }),
  ]);
  expect(f.state.exchanges).toBe(1);
  expect(first.forgejoToken).toBe(second.forgejoToken);
  expect(first).toMatchObject({
    subject: "user_alice",
    clientId: "claude-dcr",
    identity: { id: "1", login: "alice" },
  });
  await f.clerk.authenticate(request(), { write: false });
  expect(f.state.exchanges).toBe(1);
  const writer = await f.clerk.authenticate(request(), { write: true });
  expect(f.state.exchanges).toBe(2);
  expect(writer.forgejoToken).not.toBe(first.forgejoToken);
  await f.clerk.authenticate(
    new Request(resource, { headers: { Authorization: `Bearer ${await mint()}` } }),
    { write: false },
  );
  expect(f.state.exchanges).toBe(3);
});

test("a write tool without forgejo:write steps up before dispatch", async () => {
  const f = fixture();
  const reader = await mint({ scope: "forgejo:read" });
  const names = (await f.rpc(reader, "tools/list")).tools.map(
    (tool: { name: string }) => tool.name,
  );
  expect(names).toContain("issue_create");
  const stepUp = await f.rpcResponse(reader, "tools/call", {
    name: "issue_create",
    arguments: { repo: "alice/demo", title: "x" },
  });
  expect(stepUp.status).toBe(403);
  expect(stepUp.headers.get("www-authenticate")).toBe(
    'Bearer error="insufficient_scope", scope="forgejo:read forgejo:write", resource_metadata="https://mcp.example/.well-known/oauth-protected-resource/mcp"',
  );
  const batch = await f.app(
    new Request(resource, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${reader}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify([
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "issue_create", arguments: {} },
        },
      ]),
    }),
  );
  expect(batch.status).toBe(403);
  expect(f.state.writes).toBe(0);
  // A token without even forgejo:read is told to request it.
  const none = await f.rpcResponse(await mint({ scope: "profile offline_access" }), "tools/list");
  expect(none.status).toBe(403);
  expect(none.headers.get("www-authenticate")).toContain(
    'scope="profile offline_access forgejo:read"',
  );
});

test("exchanges send the Forgejo wire contract with the mapped scopes for reads and writes", async () => {
  const f = fixture();
  const at1 = await mint();
  const request = () => new Request(resource, { headers: { Authorization: `Bearer ${at1}` } });
  const reader = await f.clerk.authenticate(request(), { write: false });
  const writer = await f.clerk.authenticate(request(), { write: true });
  expect(f.state.exchangeBodies.map((body) => body.get("scope"))).toEqual([
    readForgejoScopes,
    writeForgejoScopes,
  ]);
  for (const body of f.state.exchangeBodies) {
    expect(body.get("subject_token")).toBe(at1);
    for (const absent of [
      "actor_token",
      "actor_token_type",
      "audience",
      "client_id",
      "client_secret",
    ])
      expect(body.has(absent)).toBe(false);
  }
  expect(reader.forgejoToken).toStartWith("forgejo-");
  expect(writer.forgejoToken).not.toBe(reader.forgejoToken);
  expect(f.state.issued.get(writer.forgejoToken)?.scopes).toEqual(writeForgejoScopes.split(" "));
});

test("exchanges form-encode the Basic client credentials before base64", async () => {
  const f = fixture({
    forgejoExchangeClientId: "mcp:exchange client",
    forgejoExchangeClientSecret: "s3cr+t/=%&é",
  });
  const request = new Request(resource, { headers: { Authorization: `Bearer ${await mint()}` } });
  await f.clerk.authenticate(request, { write: false });
  expect(f.state.exchangeAuthorizations).toEqual([
    `Basic ${btoa("mcp%3Aexchange+client:s3cr%2Bt%2F%3D%25%26%C3%A9")}`,
  ]);
});

test("Forgejo exchange failures map to re-authorization, step-up, denial or an outage", async () => {
  const f = fixture();
  const revoked = await mint();
  f.state.revoked.add(revoked);
  const response = await f.rpcResponse(revoked, "tools/list");
  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toStartWith('Bearer error="invalid_token"');
  // Forgejo refuses a scope set its exchange policy does not permit.
  f.state.exchangeReply = () => Response.json({ error: "invalid_scope" }, { status: 400 });
  const refused = await f.rpcResponse(await mint({ scope: "forgejo:read" }), "tools/list");
  expect(refused.status).toBe(403);
  expect(refused.headers.get("www-authenticate")).toStartWith('Bearer error="insufficient_scope"');
  f.state.exchangeReply = undefined;
  // Only status, error and error_reason classify a failure; error_description is human text.
  const cases: [Record<string, string>, number, string | null][] = [
    [{ error: "invalid_request", error_reason: "subject_token_invalid" }, 401, "invalid_token"],
    [{ error: "invalid_request", error_reason: "subject_token_expiring" }, 401, "invalid_token"],
    [{ error: "invalid_request", error_reason: "subject_not_linked" }, 403, null],
    // A misconfigured caller, source or resource is an outage, not the client's to fix.
    [{ error: "server_error" }, 500, null],
    [{ error: "unauthorized_client" }, 500, null],
    [{ error: "invalid_target" }, 500, null],
    [{ error: "invalid_client" }, 500, null],
    // Unrecognised reasons and codes, including the pre-RFC 8693 invalid_grant, are outages.
    [{ error: "invalid_request", error_reason: "subject_token_unheard_of" }, 500, null],
    [{ error: "invalid_request" }, 500, null],
    [{ error: "invalid_grant", error_reason: "subject_token_invalid" }, 500, null],
    [{ error: "invalid_grant", error_description: "linked active user required" }, 500, null],
    [{ error: "invalid_request", error_description: "linked active user required" }, 500, null],
  ];
  for (const [body, status, challenge] of cases) {
    f.state.exchangeReply = () => Response.json(body, { status: 400 });
    const response = await f.rpcResponse(await mint(), "tools/list");
    expect({ body, status: response.status }).toEqual({ body, status });
    const header = response.headers.get("www-authenticate");
    if (challenge) expect(header).toStartWith(`Bearer error="${challenge}"`);
    else expect(header).toBeNull();
  }
  f.state.exchangeReply = undefined;
  // Lifetimes beyond the five-minute policy cap, or missing, break the contract.
  for (const expiresIn of [301, 0, "300", undefined]) {
    f.state.expiresIn = expiresIn;
    expect((await f.rpcResponse(await mint(), "tools/list")).status).toBe(500);
  }
});

test("auth accepts decimal identity IDs but never coerces arrays into them", async () => {
  const f = fixture();
  for (const id of [123, 1e20, "00123"]) {
    f.state.identityReply = () => Response.json({ id, login: "alice", extra: true });
    const user = await f.clerk.authenticate(f.modernRequest(await mint(), "tools/list"), {
      write: false,
    });
    expect(user.identity).toEqual({ id: String(id), login: "alice" });
  }
  for (const id of [[123], ["123"], null, false, -1, 1.5, "1e2", " 123"]) {
    f.state.identityReply = () => Response.json({ id, login: "alice" });
    const response = await f.rpcResponse(await mint(), "tools/list");
    expect(response.status).toBe(500);
    expect(response.headers.get("www-authenticate")).toBeNull();
  }
  for (const [upstream, expected] of [
    [401, 403],
    [403, 403],
    [502, 500],
  ] as const) {
    f.state.identityReply = () => new Response(null, { status: upstream });
    expect((await f.rpcResponse(await mint(), "tools/list")).status).toBe(expected);
  }
});

test("a Forgejo or issuer outage at the exchange is retryable and never a challenge", async () => {
  const f = fixture();
  for (const reason of ["issuer_unavailable", "source_unavailable"]) {
    f.state.exchangeReply = () =>
      Response.json(
        { error: "temporarily_unavailable", error_reason: reason },
        { status: 503, headers: { "Retry-After": "30" } },
      );
    const outage = await f.rpcResponse(await mint(), "tools/list");
    expect(outage.status).toBe(503);
    expect(outage.headers.get("retry-after")).toBe("30");
    expect(outage.headers.get("www-authenticate")).toBeNull();
    expect(await outage.json()).toEqual({ error: "temporarily_unavailable" });
  }
  // A proxy in front of Forgejo answering 5xx without an OAuth body is the same outage.
  f.state.exchangeReply = () => new Response("Bad Gateway", { status: 502 });
  const gateway = await f.rpcResponse(await mint(), "tools/list");
  expect(gateway.status).toBe(503);
  expect(gateway.headers.get("retry-after")).toBeNull();
  expect(gateway.headers.get("www-authenticate")).toBeNull();
  f.state.exchangeReply = undefined;
  expect((await f.rpcResponse(await mint(), "tools/list")).status).toBe(200);
});

test("a Clerk JWKS outage is retryable and never a challenge", async () => {
  const f = fixture();
  f.state.jwksDown = true;
  const response = await f.rpcResponse(await mint(), "tools/list");
  expect(response.status).toBe(503);
  expect(response.headers.get("retry-after")).toBe("30");
  expect(response.headers.get("www-authenticate")).toBeNull();
  expect(await response.json()).toEqual({ error: "temporarily_unavailable" });
});

test("users outside the allowlist or without a linked Forgejo account are denied without a challenge", async () => {
  const f = fixture({ allowedUsers: ["alice", "bob"] });
  const eve = await f.rpcResponse(await mint({ sub: "user_eve" }), "tools/list");
  expect(eve.status).toBe(403);
  expect(eve.headers.get("www-authenticate")).toBeNull();
  const unlinked = await f.rpcResponse(await mint({ sub: "user_unlinked" }), "tools/list");
  expect(unlinked.status).toBe(403);
  expect(unlinked.headers.get("www-authenticate")).toBeNull();
  expect((await f.rpcResponse(await mint({ sub: "user_bob" }), "tools/list")).status).toBe(200);
});

test.each(["legacy", "modern"] as const)(
  "HTTP MCP tools use the shared core and approvals bound to user and client (%s)",
  async (protocol) => {
    const f = fixture();
    const alice = await mint();
    const rpc = async (token: string, method: string, params?: Record<string, unknown>) => {
      if (protocol === "legacy") return f.rpc(token, method, params);
      const response = await f.modern(token, method, params);
      expect(response.status).toBe(200);
      return response.body.result;
    };
    if (protocol === "legacy") {
      const initialized = await rpc(alice, "initialize", {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      });
      expect(initialized.serverInfo.name).toBe("forgejo");
    } else {
      const discovered = await rpc(alice, "server/discover");
      expect(discovered.supportedVersions).toContain("2026-07-28");
    }
    const tools = await rpc(alice, "tools/list");
    const names = tools.tools.map((tool: { name: string }) => tool.name);
    expect(names).toContain("repo_view");
    expect(names).toContain("issue_create");
    for (const omitted of ["repo_create", "repo_delete", "pr_checkout", "api"])
      expect(names).not.toContain(omitted);
    const createIssue = tools.tools.find((tool: { name: string }) => tool.name === "issue_create");
    expect(createIssue.inputSchema.required).toContain("title");
    expect(createIssue.inputSchema.required).not.toContain("_approval");
    expect(createIssue.inputSchema.properties).toMatchObject({
      title: { type: "string", minLength: 1 },
      label: { type: "array", items: { type: "string", minLength: 1 }, default: [] },
    });
    // The edit tools take the catalog's label field as is, so an empty set is the MCP way to clear.
    for (const name of ["issue_edit", "pr_edit"]) {
      const editTool = tools.tools.find((tool: { name: string }) => tool.name === name);
      expect(editTool.inputSchema.properties.label).toEqual({
        type: "array",
        items: { type: "string", minLength: 1 },
      });
    }
    const view = await rpc(alice, "tools/call", {
      name: "repo_view",
      arguments: { repo: "alice/demo" },
    });
    expect(view.structuredContent.status).toBe("success");
    const rejected = await rpc(alice, "tools/call", {
      name: "repo_view",
      arguments: { repo: "alice/demo", host: "https://attacker.example" },
    });
    expect(rejected.isError).toBe(true);
    const create = (token: string, extra: Record<string, unknown> = {}) =>
      rpc(token, "tools/call", {
        name: "issue_create",
        arguments: { repo: "alice/demo", title: "Approval test", ...extra },
      });
    const dryRun = await create(alice, { _dry_run: true });
    expect(dryRun.structuredContent).toMatchObject({
      status: "success",
      error: null,
      effects: [{ action: "issue.create", state: "planned" }],
      next_steps: [],
    });
    const planned = await create(alice);
    const outcome = planned.structuredContent as CommandOutcome;
    expect(outcome.error?.code).toBe("approval.required");
    expect(f.state.writes).toBe(0);
    const approval = outcome.next_steps.find((step) => step.action === "approve")!;
    if (approval.action !== "approve") throw new Error("Missing approval");
    const grant = { _approval: approval.grant };
    expect(
      (await create(alice, { ...grant, title: "Changed title" })).structuredContent.error.code,
    ).toBe("approval.required");
    for (const extra of [{ host: "https://attacker.example" }, { _dry_run: "false" }]) {
      expect(await create(alice, { ...grant, ...extra })).toMatchObject({
        isError: true,
        content: [{ type: "text", text: "Invalid tool arguments" }],
      });
    }
    for (const token of [
      await mint({ sub: "user_bob" }),
      await mint({ clientId: "other-client" }),
    ]) {
      const refused = await create(token, grant);
      expect(refused.structuredContent.error.code).toBe("approval.required");
    }
    expect(f.state.writes).toBe(0);
    const beforeWrite = f.effectConnections();
    const executed = await create(alice, grant);
    expect(executed.structuredContent).toMatchObject({
      status: "success",
      effects: [{ action: "issue.create", state: "succeeded" }],
    });
    expect(f.state.writes).toBe(1);
    if (protocol === "modern") expect(f.sdkServers()).toBe(0);
    expect(f.effectConnections()).toBe(beforeWrite + 1);
  },
);

test.each(["modern", "legacy", "modern SDK envelope"] as const)(
  "an authenticated %s Effect issue write is not replayed after losing its response",
  async (protocol) => {
    const sends: {
      method: string | undefined;
      path: string | undefined;
      body: string;
      authorization: string | undefined;
    }[] = [];
    // Close only the request's socket, leaving the fake Host able to observe a replay.
    const upstream = createServer((request) => {
      let body = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        sends.push({
          method: request.method,
          path: request.url,
          body,
          authorization: request.headers.authorization,
        });
        request.socket.destroy();
      });
    });
    await new Promise<void>((resolve, reject) => {
      upstream.once("error", reject);
      upstream.listen(0, "127.0.0.1", resolve);
    });
    try {
      const address = upstream.address();
      if (!address || typeof address === "string") throw new Error("Missing loopback address");
      const f = fixture({}, ":memory:", {
        issues: `http://127.0.0.1:${address.port}`,
      });
      const post = (token: string, method: string, params?: Record<string, unknown>) => {
        if (protocol === "legacy") return f.rpcResponse(token, method, params);
        // SDK 2.4 accepts a string state. Exercise its compatibility framing without a
        // separate execution path or a retry if the forwarded mutation loses its response.
        const data =
          protocol === "modern SDK envelope" && method === "tools/call"
            ? { ...params, requestState: "stale" }
            : params;
        return f.app(f.modernRequest(token, method, data));
      };
      const arguments_ = { repo: "alice/demo", title: "Lost response" };
      const create = (token: string, grant?: string) =>
        post(token, "tools/call", {
          name: "issue_create",
          arguments: { ...arguments_, _approval: grant },
        });
      const reader = await mint({ scope: "forgejo:read" });
      const listed = await post(reader, "tools/list");
      expect(listed.status).toBe(200);
      expect((await listed.json()).result.tools).toContainEqual(
        expect.objectContaining({ name: "issue_create" }),
      );
      const rejected = await create("invalid");
      expect(rejected.status).toBe(401);
      expect(rejected.headers.get("www-authenticate")).toContain('error="invalid_token"');
      const denied = await create(reader);
      expect(denied.status).toBe(403);
      expect(denied.headers.get("www-authenticate")).toContain(
        'error="insufficient_scope", scope="forgejo:read forgejo:write"',
      );
      expect(f.effectConnections()).toBe(0);

      const writer = await mint();
      const plan = await create(writer);
      expect(plan.status).toBe(200);
      const { error } = (await plan.json()).result.structuredContent;
      expect(error.code).toBe("approval.required");
      expect(sends).toEqual([]);
      const result = await create(writer, error.details.approve._approval);
      expect(result.status).toBe(200);
      const issued = [...f.state.issued.entries()].find(([, token]) =>
        token.scopes.includes("write:issue"),
      );
      expect(issued).toBeDefined();
      expect(issued?.[1].scopes).toEqual(writeForgejoScopes.split(" "));
      expect(sends.map(({ body, ...request }) => ({ ...request, body: JSON.parse(body) }))).toEqual(
        [
          {
            method: "POST",
            path: "/api/v1/repos/alice/demo/issues",
            body: { title: "Lost response", assignees: [] },
            authorization: `token ${issued?.[0]}`,
          },
        ],
      );
      expect(f.state.writes).toBe(1);
      expect((await result.json()).result).toMatchObject({
        isError: true,
        structuredContent: {
          status: "error",
          error: { code: "issue.network" },
          effects: [{ action: "issue.create", state: "unknown", details: { transmitted: true } }],
          next_steps: [],
        },
      });
      expect(f.effectConnections()).toBe(2);
      // Legacy frames every exchange; modern compatibility frames only the two admitted calls.
      expect(f.sdkServers()).toBe(
        protocol === "legacy" ? 3 : protocol === "modern SDK envelope" ? 2 : 0,
      );
    } finally {
      await new Promise<void>((resolve, reject) => {
        upstream.close((error) => (error ? reject(error) : resolve()));
        upstream.closeAllConnections();
      });
    }
  },
);

test("HTTP MCP exploration tools read repository files through the core api command", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  const tools = await f.rpc(token, "tools/list");
  const names = tools.tools.map((tool: { name: string }) => tool.name);
  for (const name of ["repo_branches", "repo_tags", "repo_ls", "repo_tree", "repo_file"])
    expect(names).toContain(name);
  const call = async (name: string, args: Record<string, unknown>) =>
    (await f.rpc(token, "tools/call", { name, arguments: args }))
      .structuredContent as CommandOutcome;

  expect((await call("repo_branches", { repo: "alice/demo" })).result?.items).toEqual([
    { name: "main", commit_sha: "c1", protected: true },
  ]);
  expect((await call("repo_tags", { repo: "alice/demo" })).result?.items).toEqual([
    { name: "v1.0.0", commit_sha: "c1", message: null },
  ]);
  const root = await call("repo_ls", { repo: "alice/demo" });
  expect(root.command).toBe("repo ls");
  expect(root.result?.entries).toMatchObject([
    { path: "README.md", type: "file" },
    { path: "src", type: "dir" },
  ]);

  const tree = await call("repo_tree", { repo: "alice/demo" });
  expect(tree.context).toMatchObject({ repository: "alice/demo", ref: "main" });
  expect(tree.result).toMatchObject({
    sha: "main",
    total_count: 3,
    has_more: false,
    entries: [
      { path: "README.md", type: "file", size: 18 },
      { path: "src", type: "dir" },
      { path: "src/link", type: "symlink", size: 4 },
    ],
  });
  const subtree = await call("repo_tree", { repo: "alice/demo", path: "src/lib", ref: "main" });
  expect(subtree.result?.entries).toEqual([{ path: "src/lib/index.ts", type: "file", size: 5 }]);

  const readme = await call("repo_file", {
    repo: "alice/demo",
    path: "/README.md",
    ref: "v1.0.0",
    start_line: 2,
  });
  expect(readme.result).toMatchObject({
    binary: false,
    total_lines: 3,
    start_line: 2,
    end_line: 3,
    truncated: false,
    content: "two\nthree",
  });
  const window = await call("repo_file", {
    repo: "alice/demo",
    path: "README.md",
    ref: "v1.0.0",
    end_line: 1,
  });
  expect(window.result).toMatchObject({ content: "one", end_line: 1, truncated: false });
  expect((await call("repo_file", { repo: "alice/demo", path: "logo.png" })).result).toMatchObject({
    binary: true,
    sha: "sha-logo.png",
  });
  expect(
    (await call("repo_file", { repo: "alice/demo", path: "src", ref: "main" })).error?.code,
  ).toBe("repository.not_a_file");
  expect(
    (await call("repo_file", { repo: "alice/demo", path: "missing.txt" })).error,
  ).toMatchObject({ code: "repository.not_found", message: "file not found" });
  expect((await call("repo_file", { repo: "alice/demo", path: "../etc" })).error?.code).toBe(
    "input.invalid",
  );
});

test("2026-07-28 clients discover the server, list tools, and call them over HTTP", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  const discovered = await f.modern(token, "server/discover");
  expect(discovered.status).toBe(200);
  expect(discovered.body.result.supportedVersions).toContain("2026-07-28");
  expect(discovered.body.result.capabilities.tools).toBeDefined();
  const listed = await f.modern(token, "tools/list");
  expect(listed.status).toBe(200);
  const tools = listed.body.result.tools as {
    name: string;
    inputSchema: Record<string, unknown>;
  }[];
  expect(tools.map((tool) => tool.name)).toContain("repo_view");
  expect(tools.map((tool) => tool.name)).not.toContain("repo_delete");
  // 2026-07-28 reads schemas without `$schema` as JSON Schema 2020-12, so emit that dialect.
  for (const tool of tools)
    expect(tool.inputSchema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
  const called = await f.modern(token, "tools/call", {
    name: "repo_view",
    arguments: { repo: "alice/demo" },
  });
  expect(called.status).toBe(200);
  expect(called.body.result).toMatchObject({
    resultType: "complete",
    isError: false,
    structuredContent: { status: "success" },
  });
  const mismatched = await f.app(
    new Request("https://mcp.example/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2026-07-28",
        "Mcp-Method": "tools/list",
        "Mcp-Name": "repo_delete",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "repo_view",
          arguments: { repo: "alice/demo" },
          _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" },
        },
      }),
    }),
  );
  expect(mismatched.status).toBe(400);
});

test.each(["application/json, text/event-stream", "application/json", "absent"])(
  "modern Effect admission does not require SSE Accept (Accept: %s)",
  async (accept) => {
    const f = fixture({ readOnly: true });
    const request = f.modernRequest(await mint({ scope: "forgejo:read" }), "tools/call", {
      name: "repo_view",
      arguments: { repo: "alice/demo" },
    });
    if (accept === "absent") request.headers.delete("Accept");
    else request.headers.set("Accept", accept);
    const response = await f.app(request);
    expect(response.status).toBe(200);
    expect((await response.json()).result.structuredContent.status).toBe("success");
    expect(f.sdkServers()).toBe(0);
  },
);

test("the standard Effect endpoint matches modern tools and their wire results", async () => {
  const effect = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  for (const [method, params] of [
    ["server/discover", {}],
    ["tools/list", {}],
    [
      "tools/call",
      { name: "repo_file", arguments: { repo: "alice/demo", path: "README.md", ref: "v1.0.0" } },
    ],
    ["tools/call", { name: "repo_file", arguments: { repo: "alice/demo", path: "missing.txt" } }],
    ["tools/call", { name: "repo_view", arguments: { repo: "alice/demo", host: "other" } }],
    ["tools/call", { name: "issue_create" }],
  ] as const) {
    const request = effect.modernRequest(token, method, params);
    const [old, replacement] = await Promise.all([
      effect.sdkRead(request.clone()),
      effect.app(request),
    ]);
    expect(replacement.status).toBe(old.status);
    expect(await replacement.json()).toEqual(await old.json());
  }
  // An SDK server would be instantiated by the existing framework for these requests.
  const request = effect.modernRequest("invalid", "tools/list");
  request.headers.delete("Accept");
  expect((await effect.app(request)).status).toBe(401);
  expect(effect.sdkServers()).toBe(0);
  expect(effect.state.exchanges).toBe(1);
  expect(effect.state.exchangeBodies[0]?.get("scope")).toBe(readForgejoScopes);
});

test.each([
  ["Mcp-Name", "=?base64?cmVwb192aWV3?="],
  ["Origin", ""],
  ["Content-Type", "application/json;q=0"],
] as const)("valid modern %s headers still take the Effect path", async (header, value) => {
  const effect = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  const params = { name: "repo_view", arguments: { repo: "alice/demo" } };
  const request = effect.modernRequest(token, "tools/call", params);
  request.headers.set(header, value);
  const [old, replacement] = await Promise.all([
    effect.sdkRead(request.clone()),
    effect.app(request),
  ]);
  expect(replacement.status).toBe(200);
  expect(await replacement.json()).toEqual(await old.json());
  expect(effect.sdkServers()).toBe(0);
});

test("a legacy Streamable HTTP client negotiates and uses standard Effect tools", async () => {
  const effect = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  const client = new Client({ name: "legacy-effect", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(resource), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
    fetch: (input, init) => effect.app(new Request(input, init)),
  });
  try {
    await client.connect(transport);
    expect(client.getServerVersion()).toMatchObject({ name: "forgejo" });
    expect((await client.listTools()).tools).toEqual(
      (await effect.modern(token, "tools/list")).body.result.tools,
    );
    const params = { name: "repo_branches", arguments: { repo: "alice/demo" } };
    const legacyCall = await client.callTool(params);
    expect(legacyCall).toMatchObject({ isError: false, structuredContent: { status: "success" } });
    const invalid = { name: "repo_view", arguments: { host: "other" } };
    expect(await client.callTool(invalid)).toMatchObject({
      isError: true,
      content: [{ text: "Invalid tool arguments" }],
    });
    expect(effect.effectConnections()).toBe(1);
    // Legacy batching remains at the SDK framing layer; both reads share the HTTP identity.
    const request = effect.modernRequest(token, "tools/call", params);
    const headers = new Headers(request.headers);
    headers.set("MCP-Protocol-Version", "2025-11-25");
    headers.delete("Mcp-Method");
    headers.delete("Mcp-Name");
    const batch = new Request(resource, {
      method: "POST",
      headers,
      body: JSON.stringify(
        [1, 2].map((id) => ({ jsonrpc: "2.0", id, method: "tools/call", params })),
      ),
    });
    const response = await effect.app(batch);
    expect(response.status).toBe(200);
    const byId = (a: { id: number }, b: { id: number }) => a.id - b.id;
    expect((await response.json()).sort(byId)).toEqual(
      [1, 2].map((id) => ({ jsonrpc: "2.0", id, result: legacyCall })),
    );
    expect(effect.effectConnections()).toBe(2);
  } finally {
    await client.close();
  }
});

test("modern SDK compatibility responses and the write scope challenge survive the Effect cutover", async () => {
  const effect = fixture();
  const token = await mint({ scope: "forgejo:read" });
  const params = { name: "repo_view", arguments: { repo: "alice/demo" } };
  for (const [header, value] of [
    ["Mcp-Name", "issue_create"],
    ["Mcp-Name", "=?base64?invalid?="],
    ["Mcp-Name", "=?base64?/w==?="], // Invalid UTF-8.
    ["Mcp-Name", "=?base64?Zh==?="], // Nonzero padding bits.
    ["Mcp-Method", "tools/list"],
    ["Mcp-Protocol-Version", null],
    ["Content-Type", "text/plain"],
  ] as const) {
    const request = effect.modernRequest(token, "tools/call", params);
    if (value === null) request.headers.delete(header);
    else request.headers.set(header, value);
    const [old, replacement] = await Promise.all([
      effect.sdkRead(request.clone()),
      effect.app(request),
    ]);
    expect(replacement.status).toBe(old.status);
    expect(await replacement.json()).toEqual(await old.json());
  }
  // These names are accepted by the SDK but decoded differently by Effect 4.2.
  const sdkServersBeforeNames = effect.sdkServers();
  for (const [name, header] of [
    ["repo_view", "=?base64?77u/cmVwb192aWV3?="],
    ["unknowné", "unknowné"],
  ] as const) {
    const request = effect.modernRequest(token, "tools/call", {
      name,
      arguments: { host: "other" },
    });
    request.headers.set("Mcp-Name", header);
    const [old, replacement] = await Promise.all([
      effect.sdkRead(request.clone()),
      effect.app(request),
    ]);
    expect(old.status).toBe(200);
    expect(replacement.status).toBe(old.status);
    expect(await replacement.json()).toEqual(await old.json());
  }
  expect(effect.sdkServers()).toBe(sdkServersBeforeNames);
  const cursor = await effect.modern(
    token,
    "tools/list",
    { cursor: "ignored-by-sdk" },
    tasksCapability,
  );
  expect(cursor).toEqual(await effect.modern(token, "tools/list", {}, tasksCapability));
  expect(cursor.body.result.tools).toContainEqual(expect.objectContaining({ name: "watch_pr" }));
  expect(effect.sdkServers()).toBe(sdkServersBeforeNames + 1);
  for (const malformed of [
    { ...params, arguments: [] },
    { ...params, requestState: 42 },
    { ...params, requestState: "stale" },
  ]) {
    const request = effect.modernRequest(token, "tools/call", malformed);
    const [old, next] = await Promise.all([effect.sdkRead(request.clone()), effect.app(request)]);
    expect(next.status).toBe(old.status);
    expect(await next.json()).toEqual(await old.json());
  }
  // SDK 2.4 accepts the string state and delegates the one admitted read to Effect.
  expect(effect.effectConnections()).toBe(1);
  const write = effect.modernRequest(token, "tools/call", { name: "issue_create" });
  const denied = await effect.app(write);
  expect(denied.status).toBe(403);
  expect(denied.headers.get("www-authenticate")).toContain('scope="forgejo:read forgejo:write"');
  expect(effect.effectConnections()).toBe(1);
  expect(effect.state.writes).toBe(0);
});

test("default modern discovery and a guarded call do not construct an SDK server", async () => {
  const f = fixture();
  const token = await mint();
  expect((await f.modern(token, "server/discover")).body.result.supportedVersions).toEqual([
    "2026-07-28",
  ]);
  expect((await f.modern(token, "tools/list")).body.result.tools).toContainEqual(
    expect.objectContaining({ name: "issue_create" }),
  );
  expect(
    (
      await f.modern(token, "tools/call", {
        name: "issue_create",
        arguments: { repo: "alice/demo", title: "Plan before sending" },
      })
    ).body.result.structuredContent.error.code,
  ).toBe("approval.required");
  expect(f.state.writes).toBe(0);
  expect(f.sdkServers()).toBe(0);
  expect(f.effectConnections()).toBe(1);
});

test("the deployed MCP entrypoint reports a lost write and still serves SQLite Tasks", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forgejo-mcp-entry-"));
  directories.push(directory);
  const databasePath = join(directory, "data", "tasks.sqlite");
  // Production config requires a fixed port and an exact public Host.
  const reservation = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const { origin: publicUrl, port } = reservation.url;
  await reservation.stop(true);
  const endpoint = `${publicUrl}/mcp`;
  let fake: ReturnType<typeof fakeUpstream>;
  const writes: { body: unknown; authorization: string | undefined }[] = [];
  const upstream = createServer(async (request, response) => {
    try {
      request.setEncoding("utf8");
      let body = "";
      for await (const chunk of request) body += chunk;
      const path = request.url!;
      const base = path === "/.well-known/jwks.json" ? fapi : `http://${request.headers.host}`;
      const headers = new Headers();
      for (const [name, value] of Object.entries(request.headers))
        if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
      const answer = await fake.fetchAdapter(new URL(path, base), {
        method: request.method!,
        headers,
        redirect: "error",
        ...(body ? { body } : {}),
      });
      if (request.method === "POST" && path === "/api/v1/repos/alice/demo/issues") {
        writes.push({ body: JSON.parse(body), authorization: request.headers.authorization });
        // Drop just this response; keep the upstream listening to detect any replay.
        request.socket.destroy();
        return;
      }
      response.writeHead(answer.status, Object.fromEntries(answer.headers));
      response.end(Buffer.from(await answer.arrayBuffer()));
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  await new Promise<void>((resolve, reject) => {
    upstream.once("error", reject);
    upstream.listen(0, "127.0.0.1", resolve);
  });
  try {
    const address = upstream.address();
    if (!address || typeof address === "string") throw new Error("Expected loopback address");
    const host = `http://127.0.0.1:${address.port}`;
    fake = fakeUpstream({ ...config, publicUrl, forgejoHost: host });
    fake.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
    // Clerk requires an HTTPS issuer. Map only its fake origin to the loopback server; the JWT
    // still carries its Clerk issuer, while Forgejo uses real HTTP directly.
    const preload = join(directory, "local-clerk.ts");
    await writeFile(
      preload,
      `
const fetchLoopback = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin === ${JSON.stringify(fapi)}) {
    return fetchLoopback(new URL(url.pathname + url.search, ${JSON.stringify(host)}), init);
  }
  if (url.origin !== ${JSON.stringify(host)}) throw new Error("Unexpected test upstream");
  return fetchLoopback(input, init);
};`,
    );
    const executable = process.env.FORGEJO_MCP_TEST_BIN;
    const source = fileURLToPath(new URL("../packages/forgejo-mcp/src/main.ts", import.meta.url));
    const child = Bun.spawn(executable ? [executable] : [process.execPath, source], {
      env: {
        ...process.env,
        BUN_OPTIONS: `--preload=${preload}`,
        CLERK_FRONTEND_API: fapi,
        CLERK_PUBLISHABLE_KEY: config.clerkPublishableKey,
        FORGEJO_HOST: host,
        FORGEJO_EXCHANGE_CLIENT_ID: config.forgejoExchangeClientId,
        FORGEJO_EXCHANGE_CLIENT_SECRET: config.forgejoExchangeClientSecret,
        FORGEJO_EXCHANGE_SOURCE: config.forgejoExchangeSource,
        MCP_PUBLIC_URL: publicUrl,
        MCP_LISTEN_HOST: "127.0.0.1",
        MCP_PORT: port,
        MCP_READ_ONLY: "false",
        MCP_ALLOWED_USERS: "alice",
        MCP_ALLOWED_ORIGINS: "",
        MCP_APPROVAL_KEY: config.approvalKey,
        MCP_ENCRYPTION_KEY: config.encryptionKey,
        MCP_DATABASE_PATH: databasePath,
        NO_PROXY: "127.0.0.1",
        no_proxy: "127.0.0.1",
      },
      stdout: "ignore",
      stderr: "pipe",
      timeout: 7000,
      killSignal: "SIGKILL",
    });
    const stderr = new Response(child.stderr).text();
    try {
      const health = `${publicUrl}/healthz`;
      let ready = false;
      const deadline = performance.now() + 2500;
      while (!ready && child.exitCode === null && performance.now() < deadline) {
        ready = await fetch(health, { signal: AbortSignal.timeout(300) }).then(
          (response) => response.ok,
          () => false,
        );
        if (!ready) await Bun.sleep(25);
      }
      if (!ready) throw new Error(`MCP did not become ready at ${health}`);
      expect((await stat(databasePath)).mode & 0o777).toBe(0o600);
      const [writer, reader] = await Promise.all([
        mint({ aud: endpoint }),
        mint({ aud: endpoint, scope: "forgejo:read" }),
      ]);
      const post = async (
        token: string,
        method: string,
        params?: Record<string, unknown>,
        capabilities?: Record<string, unknown>,
      ) => {
        const request = modernEnvelope(endpoint, token, method, params, capabilities);
        const response = await fetch(request, { signal: AbortSignal.timeout(1500) });
        return { status: response.status, body: await response.json() };
      };
      expect((await post(reader, "server/discover")).body.result.capabilities.extensions).toEqual(
        tasksCapability.extensions,
      );
      const tools = (await post(reader, "tools/list", {}, tasksCapability)).body.result.tools;
      expect(tools).toContainEqual(expect.objectContaining({ name: "issue_create" }));
      expect(tools).toContainEqual(expect.objectContaining({ name: "watch_pr" }));
      const create = (token: string, grant?: string) =>
        post(token, "tools/call", {
          name: "issue_create",
          arguments: {
            repo: "alice/demo",
            title: "Lost response at the entrypoint",
            _approval: grant,
          },
        });
      expect((await create(reader)).status).toBe(403);
      const planned = await create(writer);
      expect(planned.body.result.structuredContent.error.code).toBe("approval.required");
      expect(writes).toEqual([]);
      const interrupted = await create(
        writer,
        planned.body.result.structuredContent.error.details.approve._approval,
      );
      expect(interrupted).toMatchObject({
        status: 200,
        body: {
          result: {
            isError: true,
            structuredContent: {
              error: { code: "issue.network" },
              effects: [
                { action: "issue.create", state: "unknown", details: { transmitted: true } },
              ],
              next_steps: [],
            },
          },
        },
      });
      const watched = await post(
        reader,
        "tools/call",
        { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
        tasksCapability,
      );
      expect(watched).toMatchObject({
        status: 200,
        body: { result: { resultType: "task", status: "working" } },
      });
      const params = { taskId: watched.body.result.taskId };
      expect(params.taskId).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
      expect((await post(reader, "tasks/get", params, tasksCapability)).body.result).toMatchObject({
        ...params,
        status: "working",
      });
      expect(
        (await post(reader, "tasks/cancel", params, tasksCapability)).body.result,
      ).toMatchObject({ resultType: "complete" });
      expect((await post(reader, "tasks/get", params, tasksCapability)).body.result).toMatchObject({
        ...params,
        status: "cancelled",
      });
      const issued = [...fake.state.issued.entries()].find(([, grant]) =>
        grant.scopes.includes("write:issue"),
      );
      expect(writes).toEqual([
        {
          body: { title: "Lost response at the entrypoint", assignees: [] },
          authorization: `token ${issued?.[0]}`,
        },
      ]);
    } catch (error) {
      child.kill("SIGTERM");
      const log = await stderr;
      if (!log.includes("Forgejo MCP listening")) throw new Error(log, { cause: error });
      throw error;
    } finally {
      child.kill("SIGTERM");
      await child.exited;
      await stderr;
    }
    expect(child.exitCode).toBe(0);
  } finally {
    const closed = new Promise<void>((resolve) => upstream.close(() => resolve()));
    upstream.closeAllConnections();
    await closed;
  }
}, 10_000);

test("the Effect HTTP transport keeps overlapping identities and cancellation request-scoped", async () => {
  const effect = fixture({ readOnly: true });
  const [alice, bob] = await Promise.all([mint(), mint({ sub: "user_bob" })]);
  const params = { name: "repo_view", arguments: { repo: "alice/demo" } };
  const controller = new AbortController();
  const aliceReading = Promise.withResolvers<AbortSignal | undefined>();
  const release = Promise.withResolvers<void>();
  const callers: string[] = [];
  effect.state.beforeRepoRead = async (login, signal) => {
    callers.push(login);
    if (login === "alice") {
      aliceReading.resolve(signal);
      await release.promise;
    }
    signal?.throwIfAborted();
  };
  const aliceCall = effect.app(
    new Request(effect.modernRequest(alice, "tools/call", params), { signal: controller.signal }),
  );
  try {
    const upstreamSignal = await Promise.race([
      aliceReading.promise,
      aliceCall.then(() => {
        throw new Error("Alice's call finished without reading Forgejo");
      }),
    ]);
    const bobCall = await effect.modern(bob, "tools/call", params);
    expect(bobCall.body.result).toMatchObject({ isError: false });
    expect(callers).toEqual(["alice", "bob"]);
    controller.abort();
    expect(upstreamSignal?.aborted).toBe(true);
  } finally {
    release.resolve();
  }
  expect((await aliceCall).status).toBe(499);
});

test("the authenticated Effect workflow tool shares approvals and scope across modern and legacy framing", async () => {
  const sends: unknown[] = [];
  let dropConnection = false;
  const upstream = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request, server) {
      expect(request.method).toBe("POST");
      expect(new URL(request.url).pathname).toBe(
        "/api/v1/repos/alice/demo/actions/workflows/ci.yml/dispatches",
      );
      expect(request.headers.get("authorization")).toStartWith("token forgejo-");
      sends.push(await request.json());
      if (dropConnection) await server.stop(true);
      return Response.json({ id: 7, run_number: 3 }, { status: 201 });
    },
  });
  try {
    const origin = `http://127.0.0.1:${upstream.port}`;
    const effect = fixture({}, ":memory:", { workflow: origin });
    const readOnly = fixture({ readOnly: true });
    const writer = await mint();
    const call = (server: typeof effect, token: string, extra: Record<string, unknown> = {}) =>
      server.modern(token, "tools/call", {
        name: "workflow_run",
        arguments: { repo: "alice/demo", workflow: "ci.yml", ref: "main", ...extra },
      });
    expect((await call(effect, "invalid")).status).toBe(401);
    expect((await call(effect, await mint({ scope: "forgejo:read" }))).status).toBe(403);
    expect((await call(readOnly, writer)).body.result).toMatchObject({ isError: true });
    expect(await call(effect, writer, { host: "http://127.0.0.1:1" })).toMatchObject({
      body: { result: { isError: true, content: [{ text: "Invalid tool arguments" }] } },
    });
    const dry = await call(effect, writer, { _dry_run: true });
    const parameterized = effect.modernRequest(writer, "tools/call", {
      name: "workflow_run",
      arguments: { repo: "alice/demo", workflow: "ci.yml", ref: "main", _dry_run: true },
    });
    parameterized.headers.set("Content-Type", "application/json;q=0");
    const parameterizedResponse = await effect.app(parameterized);
    expect({
      status: parameterizedResponse.status,
      body: await parameterizedResponse.json(),
    }).toEqual(dry);
    expect(dry.body.result.structuredContent.effects).toMatchObject([{ state: "planned" }]);
    expect(effect.sdkServers()).toBe(0);
    const effectConnectionsAfterDryRun = effect.effectConnections();
    const legacyDryRun = {
      name: "workflow_run",
      arguments: { repo: "alice/demo", workflow: "ci.yml", ref: "main", _dry_run: true },
    };
    expect((await effect.rpc(writer, "tools/call", legacyDryRun)).structuredContent).toEqual(
      dry.body.result.structuredContent,
    );
    expect(effect.sdkServers()).toBe(1);
    expect(effect.effectConnections()).toBe(effectConnectionsAfterDryRun + 1);
    const planned = await call(effect, writer);
    expect(planned.body.result).toMatchObject({
      isError: true,
      structuredContent: {
        error: { code: "approval.required" },
        effects: [{ state: "planned" }],
      },
    });
    const { _approval } = planned.body.result.structuredContent.error.details.approve;
    expect(await call(effect, writer, { _approval: `${_approval}tampered` })).toEqual(planned);
    expect(
      (await call(effect, await mint({ sub: "user_bob" }), { _approval })).body.result
        .structuredContent.error.code,
    ).toBe("approval.required");
    const malformed = async (header: string, value: string | null) => {
      const request = effect.modernRequest(writer, "tools/call", {
        name: "workflow_run",
        arguments: { repo: "alice/demo", workflow: "ci.yml", ref: "main", _approval },
      });
      if (value === null) request.headers.delete(header);
      else request.headers.set(header, value);
      const response = await effect.app(request);
      return { status: response.status, body: await response.json() };
    };
    for (const [header, value, status] of [
      ["Content-Type", "text/plain", 415],
      ["Mcp-Name", "repo_view", 400],
      ["Mcp-Name", null, 400],
      ["Mcp-Method", "tools/list", 400],
    ] as const) {
      expect((await malformed(header, value)).status).toBe(status);
    }
    const malformedArguments = (args: unknown) =>
      effect.modern(writer, "tools/call", { name: "workflow_run", arguments: args });
    for (const args of [null, [], "invalid"]) {
      expect(await malformedArguments(args)).toMatchObject({
        status: 200,
        body: { error: { code: -32602 } },
      });
    }
    expect(sends).toHaveLength(0);
    const sdkServersBeforeWrites = effect.sdkServers();
    const effectConnectionsBeforeWrites = effect.effectConnections();
    const succeeded = await call(effect, writer, { _approval });
    expect(succeeded.body.result.structuredContent).toMatchObject({
      status: "success",
      result: { run: { id: 7, index_in_repo: 3 } },
      effects: [{ state: "succeeded" }],
    });
    expect(sends).toEqual([{ ref: "main", inputs: {}, return_run_info: true }]);
    dropConnection = true;
    const interrupted = await call(effect, writer, { _approval });
    expect(interrupted.status).toBe(200);
    expect(interrupted.body.result.structuredContent).toMatchObject({
      status: "error",
      error: { code: "actions.network" },
      effects: [{ state: "unknown", details: { transmitted: true } }],
      next_steps: [],
    });
    expect(sends).toHaveLength(2);
    expect(effect.sdkServers()).toBe(sdkServersBeforeWrites);
    expect(effect.effectConnections()).toBe(effectConnectionsBeforeWrites + 2);
  } finally {
    upstream.stop(true);
  }
});

test.each([
  ["workflow_run", 403, "auth.required", "failed"],
  ["workflow_run", 502, "actions.request_failed", "unknown"],
  ["issue_create", 403, "auth.required", "failed"],
  ["issue_create", 502, "issue.request_failed", "unknown"],
] as const)(
  "authenticated %s classifies HTTP %i without a fallback send",
  async (name, upstreamStatus, code, state) => {
    const sends: string[] = [];
    const upstream = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        sends.push(`${request.method} ${new URL(request.url).pathname}`);
        await request.text();
        return Response.json({}, { status: upstreamStatus });
      },
    });
    try {
      const origin = `http://127.0.0.1:${upstream.port}`;
      const f = fixture({}, ":memory:", { issues: origin, workflow: origin });
      const writer = await mint();
      const isWorkflow = name === "workflow_run";
      const args = {
        repo: "alice/demo",
        ...(isWorkflow ? { workflow: "ci.yml", ref: "main" } : { title: "Fixture" }),
      };
      const call = (token: string, extra = {}) =>
        f.modern(token, "tools/call", { name, arguments: { ...args, ...extra } });
      expect((await call(await mint({ scope: "forgejo:read" }))).status).toBe(403);
      const plan = (await call(writer)).body.result.structuredContent;
      expect(plan.error?.code).toBe("approval.required");
      expect(
        (await call(writer, { _approval: "invalid" })).body.result.structuredContent.error.code,
      ).toBe("approval.required");
      expect(sends).toEqual([]);
      const response = await call(writer, plan.error.details.approve);
      expect(response.status).toBe(200);
      const result = response.body.result;
      expect(result).toMatchObject({
        isError: true,
        structuredContent: { error: { code }, effects: [{ state }], next_steps: [] },
      });
      expect(result.structuredContent.effects[0]?.details.transmitted).toBe(
        state === "unknown" ? true : undefined,
      );
      expect(f.sdkServers()).toBe(0);
      expect(sends).toEqual([
        isWorkflow
          ? "POST /api/v1/repos/alice/demo/actions/workflows/ci.yml/dispatches"
          : "POST /api/v1/repos/alice/demo/issues",
      ]);
    } finally {
      upstream.stop(true);
    }
  },
);

test("CORS preflight allows the 2026-07-28 routing headers", async () => {
  const f = fixture();
  const preflight = await f.app(
    new Request("https://mcp.example/mcp", {
      method: "OPTIONS",
      headers: { origin: config.publicUrl },
    }),
  );
  expect(preflight.status).toBe(204);
  const allowed = preflight.headers
    .get("access-control-allow-headers")!
    .split(",")
    .map((header) => header.trim().toLowerCase());
  for (const header of ["authorization", "mcp-protocol-version", "mcp-method", "mcp-name"])
    expect(allowed).toContain(header);
});

test("read-only policy hides writes, never steps up, and rejects direct calls", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  const tools = await f.rpc(token, "tools/list");
  expect(
    tools.tools.every(
      (tool: { annotations: { readOnlyHint: boolean } }) => tool.annotations.readOnlyHint,
    ),
  ).toBe(true);
  const create = { name: "issue_create", arguments: { repo: "alice/demo", title: "x" } };
  expect((await f.rpc(token, "tools/call", create)).isError).toBe(true);
  const modern = await f.modern(token, "tools/list");
  expect(modern.status).toBe(200);
  expect(modern.body.result.tools).toEqual(tools.tools);
  expect(await f.modern(token, "tools/call", create)).toMatchObject({
    status: 200,
    body: { result: { isError: true } },
  });
  expect(f.state.writes).toBe(0);
});

test("HTTP rejects hostile origins, oversized bodies and invalid hosts", async () => {
  const f = fixture();
  expect((await f.get("/mcp", { origin: "https://attacker.example" })).status).toBe(403);
  expect((await f.get("/mcp", { host: "attacker.example" })).status).toBe(421);
  expect(
    (await f.app(new Request(resource, { method: "POST", body: "x".repeat(1024 * 1024 + 1) })))
      .status,
  ).toBe(413);
});

test("exchanges are rate limited per user", async () => {
  const f = fixture();
  let limited: Response | undefined;
  for (let i = 0; i < 61; i++) {
    const response = await f.rpcResponse(await mint(), "tools/list");
    if (response.status !== 200) limited = response;
  }
  expect(limited?.status).toBe(429);
  expect(f.state.exchanges).toBe(60);
  expect((await f.rpcResponse(await mint({ sub: "user_bob" }), "tools/list")).status).toBe(200);
});

/** Forgejo 16 route-group scope categories (routers/api/v1/api.go) for the paths the core calls. */
function requiredForgejoScopes(method: string, path: string): string[] {
  const level = method === "GET" ? "read" : "write";
  // The unscoped misc group, including the Actions rerun extension's discovery route.
  if (path === "/version" || path === "/actions/extensions/rerun") return [];
  if (method === "DELETE" && path === "/repos/{owner}/{repo}")
    return [`${level}:user|organization`];
  if (path.startsWith("/user/repos") || path.startsWith("/users/"))
    return [`${level}:user`, `${level}:repository`];
  if (path === "/user") return [`${level}:user`];
  if (path.startsWith("/orgs/")) return [`${level}:organization`];
  if (/^\/repos\/\{owner\}\/\{repo\}\/(issues|milestones|labels)/.test(path))
    return [`${level}:issue`];
  if (path.startsWith("/repos/")) return [`${level}:repository`];
  throw new Error(`Unclassified Forgejo path ${path}`);
}
// Operations only the omitted repo create / repo delete commands use.
const unreachable = new Set([
  "POST /user/repos",
  "POST /orgs/{org}/repos",
  "DELETE /repos/{owner}/{repo}",
]);

test("the forgejo:read/forgejo:write scope map covers every operation the MCP can reach", () => {
  expect(forgejoScopes["forgejo:read"].join(" ")).toBe(readForgejoScopes);
  expect([...forgejoScopes["forgejo:read"], ...forgejoScopes["forgejo:write"]].join(" ")).toBe(
    writeForgejoScopes,
  );
  const names = mcpCatalog(config).map((definition) => definition.name);
  expect(names).not.toContain("repo create");
  expect(names).not.toContain("repo delete");
  const granted = (method: string): readonly string[] =>
    method === "GET"
      ? forgejoScopes["forgejo:read"]
      : [...forgejoScopes["forgejo:read"], ...forgejoScopes["forgejo:write"]];
  // Paths the gateways call outside the generated operation list (host inspection and the
  // Actions rerun extension).
  const extra = [
    { method: "GET", path: "/user" },
    { method: "GET", path: "/version" },
    { method: "GET", path: "/actions/extensions/rerun" },
    { method: "POST", path: "/repos/{owner}/{repo}/actions/runs/{run_id}/rerun" },
    { method: "POST", path: "/repos/{owner}/{repo}/actions/runs/{run_id}/jobs/{job_id}/rerun" },
    { method: "GET", path: "/repos/{owner}/{repo}/actions/jobs/{job_id}/logs" },
    // The exploration tools' reads through the core api command.
    { method: "GET", path: "/repos/{owner}/{repo}/branches" },
    { method: "GET", path: "/repos/{owner}/{repo}/tags" },
    { method: "GET", path: "/repos/{owner}/{repo}/contents" },
    { method: "GET", path: "/repos/{owner}/{repo}/contents/{filepath}" },
    { method: "GET", path: "/repos/{owner}/{repo}/git/trees/{sha}" },
  ];
  for (const operation of [...selectedOperations, ...extra]) {
    const key = `${operation.method} ${operation.path}`;
    if (unreachable.has(key)) continue;
    for (const scope of requiredForgejoScopes(operation.method, operation.path))
      expect({ key, covered: granted(operation.method).includes(scope) }).toEqual({
        key,
        covered: true,
      });
  }
});

test("configuration requires Clerk settings, Forgejo exchange credentials and a matching publishable key", () => {
  const base = {
    MCP_PUBLIC_URL: "https://mcp.example",
    FORGEJO_HOST: "https://forgejo.example",
    CLERK_FRONTEND_API: fapi,
    CLERK_PUBLISHABLE_KEY: config.clerkPublishableKey,
    FORGEJO_EXCHANGE_CLIENT_ID: "id",
    FORGEJO_EXCHANGE_CLIENT_SECRET: "secret",
    FORGEJO_EXCHANGE_SOURCE: "clerk",
    MCP_APPROVAL_KEY: config.approvalKey,
    MCP_ENCRYPTION_KEY: config.encryptionKey,
  };
  expect(() => readConfig({})).toThrow("MCP_PUBLIC_URL");
  expect(readConfig(base)).toMatchObject({
    readOnly: true,
    clerkFrontendApi: fapi,
    forgejoExchangeClientId: "id",
    forgejoExchangeClientSecret: "secret",
    forgejoExchangeSource: "clerk",
  });
  for (const key of [
    "FORGEJO_EXCHANGE_CLIENT_ID",
    "FORGEJO_EXCHANGE_CLIENT_SECRET",
    "FORGEJO_EXCHANGE_SOURCE",
  ])
    expect(() => readConfig({ ...base, [key]: undefined })).toThrow(key);
  expect(() => readConfig({ ...base, CLERK_FRONTEND_API: "http://clerk.example" })).toThrow();
  expect(() =>
    readConfig({
      ...base,
      CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from("clerk.other.example$").toString("base64")}`,
    }),
  ).toThrow("does not match");
  expect(() => readConfig({ ...base, MCP_APPROVAL_KEY: "c2hvcnQ=" })).toThrow("MCP_APPROVAL_KEY");
});

const tasksCapability = { extensions: { "io.modelcontextprotocol/tasks": {} } };

test("the standard Effect route answers a completed watch with the existing modern result", async () => {
  const effect = fixture({ readOnly: true });
  effect.ci.statuses.c0ffee1 = [{ context: "build", status: "success" }];
  const token = await mint({ scope: "forgejo:read" });
  const params = { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } };
  const denied = await effect.modern("invalid", "tools/call", params, tasksCapability);
  expect(denied.status).toBe(401);
  expect(effect.effectConnections()).toBe(0);
  const request = effect.modernRequest(token, "tools/call", params, tasksCapability);
  const [old, replacement] = await Promise.all([
    effect.sdkRead(request.clone()),
    effect.app(request),
  ]);
  expect(replacement.status).toBe(200);
  expect(replacement.headers.get("content-type")).toBe(old.headers.get("content-type"));
  expect(await replacement.json()).toEqual(await old.json());
  expect(effect.sdkServers()).toBe(0);
  expect(effect.effectConnections()).toBe(1);
});

test("the Effect Tasks adapter preserves SDK admission and negotiation errors", async () => {
  const effect = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  const watch = { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } };
  const get = { taskId: "unknown-task" };
  const compare = async (request: Request) => {
    const [old, next] = await Promise.all([effect.sdkRead(request.clone()), effect.app(request)]);
    expect(next.status).toBe(old.status);
    expect(next.headers.get("content-type")).toBe(old.headers.get("content-type"));
    const result = await next.json();
    expect(result).toEqual(await old.json());
    return result.error.code;
  };

  for (const [method, params] of [
    ["tools/call", watch],
    ["tasks/get", get],
    ["tasks/cancel", get],
  ] as const) {
    expect(await compare(effect.modernRequest(token, method, params))).toBe(-32021);
  }
  expect(effect.sdkServers()).toBe(0);

  const mismatched = effect.modernRequest(token, "tasks/get", get, tasksCapability);
  mismatched.headers.set("Mcp-Name", "different-task");
  expect(await compare(mismatched)).toBe(-32020);
  expect(
    await compare(effect.modernRequest(token, "tasks/cancel", { taskId: 12 }, tasksCapability)),
  ).toBe(-32602);
  expect(
    await compare(
      effect.modernRequest(token, "tools/call", { ...watch, requestState: 12 }, tasksCapability),
    ),
  ).toBe(-32602);
  expect(effect.effectConnections()).toBe(0);
});

test("watch_pr requires the Tasks extension", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  const discovered = await f.modern(token, "server/discover");
  expect(discovered.body.result.capabilities.extensions).toEqual({
    "io.modelcontextprotocol/tasks": {},
  });
  const names = async (capabilities: Record<string, unknown>) =>
    (await f.modern(token, "tools/list", {}, capabilities)).body.result.tools.map(
      (tool: { name: string }) => tool.name,
    );
  expect(await names({})).not.toContain("watch_pr");
  expect(await names(tasksCapability)).toContain("watch_pr");
  const tool = (await f.modern(token, "tools/list", {}, tasksCapability)).body.result.tools.find(
    (item: { name: string }) => item.name === "watch_pr",
  );
  expect(tool.annotations.readOnlyHint).toBe(true);
  expect(tool.inputSchema.required).toEqual(["repo", "pr"]);
  expect(tool.inputSchema.properties).toMatchObject({
    failFast: { type: "boolean", default: false },
    requiredOnly: { type: "boolean", default: false },
    timeoutMinutes: { type: "integer", minimum: 1, maximum: 120, default: 30 },
  });

  const required = { requiredCapabilities: tasksCapability };
  const call = await f.modern(token, "tools/call", {
    name: "watch_pr",
    arguments: { repo: "alice/demo", pr: 7 },
  });
  expect(call.body.error).toMatchObject({ code: -32021, data: required });
  for (const method of ["tasks/get", "tasks/cancel"]) {
    const denied = await f.modern(token, method, { taskId: "anything" });
    expect(denied.body.error).toMatchObject({ code: -32021, data: required });
  }
  expect(f.sdkServers()).toBe(0);
  const legacy = await f.rpc(token, "tools/list");
  expect(legacy.tools.map((tool: { name: string }) => tool.name)).not.toContain("watch_pr");
});

test("watch timeout accepts only integer minutes in the advertised range before connecting", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  const watch = (timeoutMinutes: unknown) =>
    f.modern(
      token,
      "tools/call",
      {
        name: "watch_pr",
        arguments: { repo: "alice/demo", pr: 7, timeoutMinutes },
      },
      tasksCapability,
    );
  for (const timeout of [0, 121, 1.5, "30", null]) {
    const response = await watch(timeout);
    expect(response.body.result).toMatchObject({
      isError: true,
      content: [{ text: "Invalid tool arguments" }],
    });
  }
  expect(f.effectConnections()).toBe(0);
  for (const timeout of [undefined, 1, 120]) {
    const response = await watch(timeout);
    expect(response.body.result).toMatchObject({
      resultType: "task",
      ttlMs: ((timeout ?? 30) + 60) * 60_000,
    });
  }
  expect(f.effectConnections()).toBe(3);
});

test("watch_pr returns a pollable durable task", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success", target_url: "https://forgejo.example/run/1" },
    { context: "test", status: "pending" },
  ];
  const created = await f.modern(
    token,
    "tools/call",
    { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
    tasksCapability,
  );
  expect(created.status).toBe(200);
  const task = created.body.result;
  expect(task).toMatchObject({
    resultType: "task",
    content: [],
    status: "working",
    ttlMs: 90 * 60_000,
    pollIntervalMs: 10_000,
  });
  expect(task.taskId).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
  expect(Number.isNaN(Date.parse(task.createdAt))).toBe(false);
  expect(Number.isNaN(Date.parse(task.lastUpdatedAt))).toBe(false);

  const get = () => f.modern(token, "tasks/get", { taskId: task.taskId }, tasksCapability);
  const encoded = f.modernRequest(token, "tasks/get", { taskId: task.taskId }, tasksCapability);
  encoded.headers.set("Mcp-Name", `=?base64?${Buffer.from(task.taskId).toString("base64")}?=`);
  const working = (await (await f.app(encoded)).json()).result;
  expect(working).toMatchObject({ taskId: task.taskId, status: "working", ttlMs: 90 * 60_000 });
  expect(working.statusMessage).toBe("1 of 2 checks finished on c0ffee1; pending: test");
  expect(working.result).toBeUndefined();

  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success", target_url: "https://forgejo.example/run/1" },
    { context: "test", status: "failure", description: "2 tests failed" },
  ];
  const completed = (await get()).body.result;
  expect(completed).toMatchObject({ taskId: task.taskId, status: "completed" });
  expect(completed.result.isError).toBe(false);
  expect(completed.result.structuredContent).toEqual({
    outcome: "failure",
    sha: "c0ffee1",
    failFast: false,
    requiredOnly: false,
    required: [],
    checks: [
      {
        context: "build",
        state: "success",
        description: null,
        target_url: "https://forgejo.example/run/1",
      },
      { context: "test", state: "failure", description: "2 tests failed", target_url: null },
    ],
    failed: ["test"],
    pending: [],
  });
  // The completed result is kept: later CI changes do not rewrite it.
  f.ci.statuses.c0ffee1 = [{ context: "build", status: "success" }];
  expect((await get()).body.result.result.structuredContent.outcome).toBe("failure");
  expect(f.sdkServers()).toBe(0);
});

test.each([
  ["standalone SDK", "status conversion"],
  ["standalone SDK", "body getter"],
  ["native HTTP", "status conversion"],
  ["native HTTP", "body getter"],
] as const)(
  "%s sanitizes watch %s failures and retries only on the next poll",
  async (transport, defect) => {
    let malformed: "pull" | "status" | undefined = "pull";
    const reads: string[] = [];
    const wrapClient = (client: Awaited<ReturnType<typeof connectForgejo>>) => ({
      ...client,
      async invoke(...args: Parameters<typeof client.invoke>) {
        const path = String(args[1].endpoint);
        reads.push(path);
        const outcome = await client.invoke(...args);
        const step = path.includes("/commits/") ? "status" : "pull";
        if (malformed !== step) return outcome;
        if (defect === "status conversion")
          return {
            ...outcome,
            result: { ...outcome.result, status: { toString: null, valueOf: null } },
          };
        const body = Object.defineProperty({}, step === "pull" ? "head" : "statuses", {
          get() {
            throw new Error("opaque reply getter");
          },
        });
        return { ...outcome, result: { ...outcome.result, status: 200, body } };
      },
    });
    const f = fixture({ readOnly: true }, ":memory:", {
      wrapClient,
      sdkConnect: async (options) =>
        wrapClient(await connectForgejo({ ...options, fetch: f.fetchAdapter })),
    });
    const token = await mint({ scope: "forgejo:read" });
    const send = async (method: string, params: Record<string, unknown>) => {
      const request = f.modernRequest(token, method, params, tasksCapability);
      const response = await (transport === "standalone SDK" ? f.sdkRead(request) : f.app(request));
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.error).toBeUndefined();
      return body.result;
    };
    const create = () =>
      send("tools/call", { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } });
    expect(await create()).toMatchObject({
      resultType: "complete",
      isError: true,
      content: [
        {
          type: "text",
          text: "Forgejo request failed; reconnect if your authorization has expired.",
        },
      ],
    });
    expect(reads).toEqual(["/repos/alice/demo/pulls/7"]);

    malformed = undefined;
    const task = await create();
    const poll = () => send("tasks/get", { taskId: task.taskId });
    expect(task.status).toBe("working");
    f.ci.statuses.c0ffee1 = [{ context: "build", status: "success" }];
    reads.length = 0;
    malformed = "status";
    expect(await poll()).toMatchObject({
      taskId: task.taskId,
      status: "working",
      statusMessage: "Could not reach Forgejo; retrying",
    });
    const pullPath = "/repos/alice/demo/pulls/7";
    const firstStatus = "/repos/alice/demo/commits/c0ffee1/status?page=1&limit=50";
    expect(reads).toEqual([pullPath, firstStatus]);

    malformed = undefined;
    expect(await poll()).toMatchObject({
      taskId: task.taskId,
      status: "completed",
      result: { structuredContent: { outcome: "success" } },
    });
    expect(reads).toEqual([
      pullPath,
      firstStatus,
      pullPath,
      firstStatus,
      firstStatus.replace("page=1", "page=2"),
    ]);
    await poll();
    expect(reads).toHaveLength(5);
  },
);

test("an interrupted poll does not commit a late terminal Forgejo result", async () => {
  const controller = new AbortController();
  const reading = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let hold = false;
  const f = fixture({ readOnly: true }, ":memory:", {
    wrapClient: (client) => ({
      ...client,
      async invoke(...args) {
        const result = await client.invoke(...args);
        if (hold && String(args[1].endpoint).includes("/commits/")) {
          reading.resolve();
          // A compatibility client may finish even after its caller stopped waiting.
          await release.promise;
        }
        return result;
      },
    }),
  });
  const token = await mint({ scope: "forgejo:read" });
  const { body } = await f.modern(
    token,
    "tools/call",
    {
      name: "watch_pr",
      arguments: { repo: "alice/demo", pr: 7 },
    },
    tasksCapability,
  );
  const params = { taskId: body.result.taskId };
  f.ci.statuses.c0ffee1 = [{ context: "build", status: "success" }];
  hold = true;
  const poll = f.app(
    new Request(f.modernRequest(token, "tasks/get", params, tasksCapability), {
      signal: controller.signal,
    }),
  );
  try {
    await Promise.race([
      reading.promise,
      poll.then(() => {
        throw new Error("Poll did not read Forgejo");
      }),
    ]);
    controller.abort();
    expect((await poll).status).toBe(499);
  } finally {
    release.resolve();
  }
  await Bun.sleep(25);
  hold = false;
  f.ci.statuses.c0ffee1 = [];
  expect((await f.modern(token, "tasks/get", params, tasksCapability)).body.result.status).toBe(
    "working",
  );
  expect(
    (await f.modern(token, "tasks/cancel", params, tasksCapability)).body.result.resultType,
  ).toBe("complete");
  expect((await f.modern(token, "tasks/get", params, tasksCapability)).body.result.status).toBe(
    "cancelled",
  );
});

test("watch sanitizes a Forgejo head that cannot be encoded in a status URL", async () => {
  const f = fixture({ readOnly: true });
  f.ci.head = "\ud800";
  const response = await f.modern(
    await mint({ scope: "forgejo:read" }),
    "tools/call",
    { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
    tasksCapability,
  );
  expect(response.status).toBe(200);
  expect(response.body.result).toMatchObject({
    isError: true,
    content: [{ text: "Forgejo request failed; reconnect if your authorization has expired." }],
  });
});

test("watch_pr answers directly when CI has already finished, and reports tool errors", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [{ context: "build", status: "success" }];
  const call = (args: Record<string, unknown>) =>
    f.modern(token, "tools/call", { name: "watch_pr", arguments: args }, tasksCapability);
  const direct = (await call({ repo: "alice/demo", pr: 7 })).body.result;
  expect(direct.resultType).toBe("complete");
  expect(direct.taskId).toBeUndefined();
  expect(direct.isError).toBe(false);
  expect(direct.structuredContent).toMatchObject({
    outcome: "success",
    sha: "c0ffee1",
    failed: [],
  });

  const missing = (await call({ repo: "alice/demo", pr: 404 })).body.result;
  expect(missing.isError).toBe(true);
  expect(missing.resultType).toBe("complete");
  for (const args of [
    { repo: "alice/demo", pr: 7, timeoutMinutes: 0 },
    { repo: "alice/demo", pr: 7, timeoutMinutes: 121 },
    { repo: "alice/demo" },
  ])
    expect((await call(args)).body.result.isError).toBe(true);
  const accepted = (
    await call({
      repo: "alice/demo",
      pr: 7,
      failFast: true,
      requiredOnly: true,
      timeoutMinutes: 120,
    })
  ).body.result;
  expect(accepted.structuredContent).toMatchObject({ failFast: true, requiredOnly: true });
});

test("tasks keep their owner across restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forgejo-tasks-test-"));
  directories.push(directory);
  const path = join(directory, "oauth.sqlite");
  const first = fixture({ readOnly: true }, path),
    alice = await mint({ scope: "forgejo:read" });
  first.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
  const watch = async () =>
    (
      await first.modern(
        alice,
        "tools/call",
        { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
        tasksCapability,
      )
    ).body.result.taskId as string;
  const kept = await watch(),
    cancelled = await watch();

  const bob = await mint({ scope: "forgejo:read", sub: "user_bob" });
  const otherClient = await mint({ scope: "forgejo:read", clientId: "other-client" });
  for (const method of ["tasks/get", "tasks/cancel"]) {
    expect((await first.modern("invalid", method, { taskId: kept }, tasksCapability)).status).toBe(
      401,
    );
    for (const caller of [bob, otherClient]) {
      const foreign = await first.modern(caller, method, { taskId: kept }, tasksCapability);
      const unknown = await first.modern(
        caller,
        method,
        { taskId: "unknown-task" },
        tasksCapability,
      );
      expect(foreign.body.error.code).toBe(-32602);
      expect(foreign).toEqual(unknown);
    }
  }

  const cancel = await first.modern(alice, "tasks/cancel", { taskId: cancelled }, tasksCapability);
  expect(cancel.body.error).toBeUndefined();
  expect(cancel.body.result.resultType).toBe("complete");
  expect(first.sdkServers()).toBe(0);
  await first.app.dispose();
  apps.delete(first.app);
  first.store.close();

  const second = fixture({ readOnly: true }, path);
  const resumedList = await second.modern(alice, "tools/list", {}, tasksCapability);
  expect(resumedList.body.result.tools).toContainEqual(
    expect.objectContaining({ name: "watch_pr" }),
  );
  expect(second.sdkServers()).toBe(0);
  second.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
  const token = await mint({ scope: "forgejo:read" });
  expect(token).not.toBe(alice);
  const get = async (taskId: string) =>
    (await second.modern(token, "tasks/get", { taskId }, tasksCapability)).body.result;
  expect((await get(cancelled)).status).toBe("cancelled");
  expect((await get(kept)).status).toBe("working");
  second.ci.statuses.c0ffee1 = [{ context: "build", status: "success" }];
  expect(await get(kept)).toMatchObject({
    status: "completed",
    result: { isError: false, structuredContent: { outcome: "success" } },
  });
  const again = await second.modern(token, "tasks/cancel", { taskId: kept }, tasksCapability);
  expect(again.body.error.code).toBe(-32602);
  expect(second.sdkServers()).toBe(0);
});

test("a push to the pull request supersedes a running watch", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
  const { taskId } = (
    await f.modern(
      token,
      "tools/call",
      { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
      tasksCapability,
    )
  ).body.result;
  f.ci.head = "beef002";
  f.ci.statuses.beef002 = [{ context: "build", status: "success" }];
  const done = (await f.modern(token, "tasks/get", { taskId }, tasksCapability)).body.result;
  expect(done).toMatchObject({ status: "completed", result: { isError: false } });
  expect(done.result.structuredContent).toMatchObject({
    outcome: "superseded",
    sha: "c0ffee1",
    superseded_by: "beef002",
    checks: [{ context: "build", state: "pending" }],
    pending: ["build"],
  });
});

test("watches end with a timeout at their deadline, even while Forgejo reads keep failing", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success" },
    { context: "test", status: "pending" },
  ];
  const watch = async () =>
    (
      await f.modern(
        token,
        "tools/call",
        { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, timeoutMinutes: 1 } },
        tasksCapability,
      )
    ).body.result as { taskId: string; ttlMs: number };
  const seen = await watch(),
    failing = await watch();
  expect(seen.ttlMs).toBe(61 * 60_000);
  const get = async (taskId: string) =>
    (await f.modern(token, "tasks/get", { taskId }, tasksCapability)).body.result;
  try {
    setSystemTime(Date.now() + 2 * 60_000);
    expect(await get(seen.taskId)).toMatchObject({
      status: "completed",
      result: {
        isError: false,
        structuredContent: {
          outcome: "timeout",
          sha: "c0ffee1",
          checks: [
            { context: "build", state: "success" },
            { context: "test", state: "pending" },
          ],
          pending: ["test"],
        },
      },
    });
    f.ci.down = true;
    expect(await get(failing.taskId)).toMatchObject({
      status: "completed",
      result: { isError: false, structuredContent: { outcome: "timeout", sha: "c0ffee1" } },
    });
  } finally {
    setSystemTime();
  }
});

test("tasks expire and maintenance prunes them", async () => {
  const f = fixture({ readOnly: true }),
    alice = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
  const watch = async (timeoutMinutes: number) =>
    (
      await f.modern(
        alice,
        "tools/call",
        { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, timeoutMinutes } },
        tasksCapability,
      )
    ).body.result.taskId as string;
  const short = await watch(1),
    long = await watch(120);
  const get = (token: string, taskId: string) =>
    f.modern(token, "tasks/get", { taskId }, tasksCapability);
  try {
    // One minute past the short watch's ttl of 61 minutes, before any prune has run.
    setSystemTime(Date.now() + 62 * 60_000);
    const token = await mint({ scope: "forgejo:read" });
    expect((await get(token, short)).body.error.code).toBe(-32602);
    expect((await get(token, long)).body.result.status).toBe("working");
    f.store.prune();
  } finally {
    setSystemTime();
  }
  const token = await mint({ scope: "forgejo:read" });
  // Back before the expiry, only a deleted row can still be unknown.
  expect((await get(token, short)).body.error.code).toBe(-32602);
  expect((await get(token, long)).body.result.status).toBe("working");
  expect(f.sdkServers()).toBe(0);
});

test("watch_pr failFast ends a task on the first failing check", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "pending" },
    { context: "test", status: "pending" },
  ];
  const created = await f.modern(
    token,
    "tools/call",
    { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, failFast: true } },
    tasksCapability,
  );
  const { taskId } = created.body.result;
  expect(created.body.result.status).toBe("working");
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "error" },
    { context: "test", status: "pending" },
  ];
  const completed = (await f.modern(token, "tasks/get", { taskId }, tasksCapability)).body.result;
  expect(completed.status).toBe("completed");
  expect(completed.result.structuredContent).toMatchObject({
    outcome: "failure",
    failFast: true,
    failed: ["build"],
    pending: ["test"],
  });
});

test("watch_pr requiredOnly considers only the base branch's required checks", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.base = "release/1.x";
  f.ci.protection = { enable_status_check: true, status_check_contexts: ["ci/*", "deploy"] };
  f.ci.statuses.c0ffee1 = [
    { context: "ci/build", status: "pending" },
    { context: "lint", status: "failure" },
  ];
  const arguments_ = { repo: "alice/demo", pr: 7, requiredOnly: true, failFast: true };
  const created = await f.modern(
    token,
    "tools/call",
    { name: "watch_pr", arguments: arguments_ },
    tasksCapability,
  );
  const { taskId } = created.body.result;
  expect(created.body.result.status).toBe("working");
  const get = async () =>
    (await f.modern(token, "tasks/get", { taskId }, tasksCapability)).body.result;
  const working = await get();
  expect(working.status).toBe("working");
  expect(working.statusMessage).toBe(
    "0 of 2 checks finished on c0ffee1; pending: ci/build, deploy",
  );

  f.ci.statuses.c0ffee1 = [
    { context: "ci/build", status: "success" },
    { context: "lint", status: "failure" },
    { context: "deploy", status: "warning" },
  ];
  const completed = await get();
  expect(completed.status).toBe("completed");
  expect(completed.result.structuredContent).toEqual({
    outcome: "success",
    sha: "c0ffee1",
    failFast: true,
    requiredOnly: true,
    required: ["ci/*", "deploy"],
    checks: [
      { context: "ci/build", state: "success", description: null, target_url: null },
      { context: "lint", state: "failure", description: null, target_url: null },
      { context: "deploy", state: "warning", description: null, target_url: null },
    ],
    failed: [],
    pending: [],
  });
});

test("watch_pr requiredOnly answers success at once when the base branch requires nothing", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "pending" },
    { context: "lint", status: "failure" },
  ];
  const call = async () =>
    (
      await f.modern(
        token,
        "tools/call",
        { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, requiredOnly: true } },
        tasksCapability,
      )
    ).body.result;
  const expected = {
    outcome: "success",
    sha: "c0ffee1",
    failFast: false,
    requiredOnly: true,
    required: [],
    checks: [
      { context: "build", state: "pending", description: null, target_url: null },
      { context: "lint", state: "failure", description: null, target_url: null },
    ],
    failed: [],
    pending: [],
  };
  // Unprotected, then protected with status checks switched off despite listed contexts.
  for (const protection of [
    undefined,
    { enable_status_check: false, status_check_contexts: ["build"] },
  ]) {
    f.ci.protection = protection;
    const direct = await call();
    expect(direct.resultType).toBe("complete");
    expect(direct.taskId).toBeUndefined();
    expect(direct.isError).toBe(false);
    expect(direct.structuredContent).toEqual(expected);
  }
});

test("watch_pr requiredOnly considers every status when checks are enforced with no listed contexts", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success" },
    { context: "lint", status: "failure" },
  ];
  f.ci.protection = { enable_status_check: true, status_check_contexts: [] };
  const result = (
    await f.modern(
      token,
      "tools/call",
      { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, requiredOnly: true } },
      tasksCapability,
    )
  ).body.result;
  expect(result.structuredContent).toMatchObject({
    outcome: "failure",
    failed: ["lint"],
    requiredOnly: true,
  });
});

test("watch_pr reads every page of a commit's statuses", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [
    ...Array.from({ length: 119 }, (_, index) => ({
      context: `job-${index}`,
      status: "success",
    })),
    { context: "last", status: "pending" },
  ];
  const result = (
    await f.modern(
      token,
      "tools/call",
      { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
      tasksCapability,
    )
  ).body.result;
  expect(result.taskId).toBeDefined();
});

test("a watch that cannot read Forgejo at its deadline times out with the checks it last saw", async () => {
  const f = fixture({ readOnly: true });
  const token = await mint({ scope: "forgejo:read" });
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success" },
    { context: "test", status: "pending" },
  ];
  const created = (
    await f.modern(
      token,
      "tools/call",
      { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, timeoutMinutes: 1 } },
      tasksCapability,
    )
  ).body.result as { taskId: string };
  const get = async () =>
    (await f.modern(token, "tasks/get", { taskId: created.taskId }, tasksCapability)).body.result;
  try {
    expect((await get()).status).toBe("working");
    f.ci.down = true;
    setSystemTime(Date.now() + 2 * 60_000);
    expect(await get()).toMatchObject({
      status: "completed",
      result: {
        structuredContent: {
          outcome: "timeout",
          checks: [
            { context: "build", state: "success" },
            { context: "test", state: "pending" },
          ],
          pending: ["test"],
        },
      },
    });
  } finally {
    setSystemTime();
  }
});
