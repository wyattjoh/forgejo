import { afterEach, expect, setSystemTime, test } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { auth, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { FetchLike, Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type {
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { connectForgejo, type FetchAdapter, type CommandOutcome } from "@wyattjoh/forgejo";
import {
  createApp,
  createMcpServer,
  ForgejoOAuth,
  OAuthStore,
  readConfig,
  type McpConfig,
} from "@wyattjoh/forgejo-mcp";

const stores: OAuthStore[] = [];
const directories: string[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) store.close();
  for (const directory of directories.splice(0)) await rm(directory, { recursive: true });
});
const verifier = "a".repeat(43);
const challenge = createHash("sha256").update(verifier).digest("base64url");
const config: McpConfig = {
  forgejoHost: "https://forgejo.example",
  publicUrl: "https://mcp.example",
  clientId: "upstream-client",
  clientSecret: "upstream-secret",
  encryptionKey: randomBytes(32).toString("base64"),
  databasePath: ":memory:",
  listenHost: "127.0.0.1",
  port: 3000,
  allowedOrigins: ["https://mcp.example"],
  allowedUsers: [],
  readOnly: false,
};
const swagger = await Bun.file(new URL("../swagger.v1.json", import.meta.url)).text();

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

function fixture(settings: Partial<McpConfig> = {}, expires = 3600, databasePath = ":memory:") {
  const settingsWithDefaults = { ...config, ...settings };
  const store = new OAuthStore(databasePath, config.encryptionKey);
  const { ci, route: ciRoute } = ciFixture();
  stores.push(store);
  let refreshes = 0,
    writes = 0;
  const fetchAdapter: FetchAdapter = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/login/oauth/access_token")) {
      const body = new URLSearchParams(String(init?.body));
      expect(body.get("client_secret")).toBe("upstream-secret");
      expect(body.get("client_id")).toBe("upstream-client");
      if (body.get("grant_type") === "refresh_token") refreshes++;
      else {
        expect(body.get("redirect_uri")).toBe("https://mcp.example/oauth/callback");
        expect(body.get("code_verifier")?.length).toBe(43);
      }
      return Response.json({
        access_token:
          body.get("code") === "bob-code" || body.get("refresh_token") === "bob-refresh-secret"
            ? "bob-user-secret"
            : "forgejo-user-secret",
        refresh_token:
          body.get("code") === "bob-code" || body.get("refresh_token") === "bob-refresh-secret"
            ? "bob-refresh-secret"
            : "forgejo-refresh-secret",
        expires_in: refreshes ? 3600 : expires,
        token_type: "bearer",
      });
    }
    if (url.endsWith("/api/v1/user"))
      return Response.json(
        new Headers(init?.headers).get("authorization")?.includes("bob-user-secret")
          ? { id: 2, login: "bob" }
          : { id: 1, login: "alice" },
      );
    if (url.endsWith("/api/v1/version")) return Response.json({ version: "16.0.2" });
    if (url.endsWith("/swagger.v1.json")) return new Response(swagger);
    if (url.endsWith("/api/v1/repos/alice/demo")) {
      expect(new Headers(init?.headers).get("authorization")).toContain("forgejo-user-secret");
      if (init?.method === "DELETE") {
        writes++;
        return new Response(null, { status: 204 });
      }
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
      });
    }
    const explored = exploreFixture(new URL(url)) ?? ciRoute(new URL(url));
    if (explored) return explored;
    throw new Error(`Unexpected fixture URL ${url}`);
  };
  const oauth = new ForgejoOAuth(settingsWithDefaults, store, fetchAdapter);
  const app = createApp(settingsWithDefaults, oauth, (options, user, signal, tasks) =>
    createMcpServer(options, user, signal, {
      tasks,
      connect: (args) => connectForgejo({ ...args, fetch: fetchAdapter }),
    }),
  );
  const get = (path: string, headers: Record<string, string> = {}) =>
    app(new Request(`https://mcp.example${path}`, { headers }));
  const post = (path: string, body: Record<string, string>, headers: Record<string, string> = {}) =>
    app(
      new Request(`https://mcp.example${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers },
        body: new URLSearchParams(body),
      }),
    );
  const register = async () => {
    const response = await app(
      new Request("https://mcp.example/oauth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "Test MCP client",
          redirect_uris: ["http://127.0.0.1:4567/callback"],
          token_endpoint_auth_method: "none",
        }),
      }),
    );
    expect(response.status).toBe(201);
    return (await response.json()).client_id as string;
  };
  const start = async (clientId: string, scope = "forgejo:read forgejo:write") => {
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      redirect_uri: "http://127.0.0.1:4567/callback",
      resource: oauth.resource,
      code_challenge_method: "S256",
      code_challenge: challenge,
      state: "client-state",
      scope,
    });
    const response = await get(`/oauth/authorize?${params}`);
    expect(response.status).toBe(200);
    // no-referrer makes browser form submissions send Origin: null, which consent rejects.
    expect(response.headers.get("referrer-policy")).toBe("strict-origin");
    const html = await response.text();
    const transaction = html.match(/name="transaction" value="([^"]+)"/)![1]!;
    const cookie = response.headers.get("set-cookie")!.split(";")[0]!;
    return { transaction, cookie };
  };
  const login = async (scope?: string, upstreamCode = "upstream-code") => {
    const clientId = await register(),
      { transaction, cookie } = await start(clientId, scope);
    const consent = await post(
      "/oauth/consent",
      { transaction, decision: "allow" },
      { cookie, origin: config.publicUrl },
    );
    expect(consent.status).toBe(302);
    const upstream = new URL(consent.headers.get("location")!);
    expect(upstream.origin).toBe("https://forgejo.example");
    expect(upstream.searchParams.get("code_challenge_method")).toBe("S256");
    expect(upstream.searchParams.get("redirect_uri")).toBe("https://mcp.example/oauth/callback");
    const callback = await get(`/oauth/callback?state=${transaction}&code=${upstreamCode}`, {
      cookie,
    });
    expect(callback.status).toBe(302);
    const redirect = new URL(callback.headers.get("location")!);
    expect(redirect.searchParams.get("state")).toBe("client-state");
    expect(redirect.searchParams.get("iss")).toBe(config.publicUrl);
    const code = redirect.searchParams.get("code")!;
    const tokenForm = {
      grant_type: "authorization_code",
      client_id: clientId,
      redirect_uri: "http://127.0.0.1:4567/callback",
      resource: oauth.resource,
      code_verifier: verifier,
      code,
    };
    const response = await post("/oauth/token", tokenForm);
    expect(response.status).toBe(200);
    const tokens = (await response.json()) as {
      access_token: string;
      refresh_token: string;
      scope: string;
    };
    return { clientId, code, tokenForm, tokens };
  };
  const rpc = async (token: string, method: string, params: unknown = {}) => {
    const response = await app(
      new Request("https://mcp.example/mcp", {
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
    expect(response.status).toBe(200);
    return (await response.json()).result;
  };
  /** A 2026-07-28 request: per-request `_meta` envelope plus the SEP-2243 routing headers. */
  const modern = async (
    token: string,
    method: string,
    params: Record<string, unknown> = {},
    capabilities: Record<string, unknown> = {},
  ) => {
    const name =
      typeof params.name === "string"
        ? params.name
        : typeof params.taskId === "string"
          ? params.taskId
          : undefined;
    const response = await app(
      new Request("https://mcp.example/mcp", {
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
      }),
    );
    return { status: response.status, body: await response.json() };
  };
  return {
    app,
    oauth,
    store,
    get,
    post,
    register,
    start,
    login,
    rpc,
    modern,
    ci,
    counts: () => ({ refreshes, writes }),
  };
}

test("MCP advertises its OAuth resource and Forgejo broker endpoints", async () => {
  const f = fixture();
  const challengeResponse = await f.get("/mcp");
  expect(challengeResponse.status).toBe(401);
  expect(challengeResponse.headers.get("www-authenticate")).toContain(
    "/.well-known/oauth-protected-resource/mcp",
  );
  expect(await (await f.get("/.well-known/oauth-protected-resource/mcp")).json()).toMatchObject({
    resource: "https://mcp.example/mcp",
    authorization_servers: ["https://mcp.example"],
  });
  expect(await (await f.get("/.well-known/oauth-authorization-server")).json()).toMatchObject({
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
  });
});

test("the MCP SDK discovers, registers, authorizes, and calls tools over HTTP", async () => {
  const f = fixture();
  let information: OAuthClientInformationMixed | undefined;
  let tokens: OAuthTokens | undefined;
  let authorizationUrl: URL | undefined;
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
      information = value;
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
  const fetchFn: FetchLike = (input, init) => f.app(new Request(input, init));
  const options = { serverUrl: f.oauth.resource, scope: "forgejo:read", fetchFn };
  expect(await auth(provider, options)).toBe("REDIRECT");
  expect(information?.client_id).toBeTruthy();
  const consentPage = await f.app(new Request(authorizationUrl!));
  expect(consentPage.status).toBe(200);
  const cookie = consentPage.headers.get("set-cookie")!.split(";")[0]!;
  const transaction = (await consentPage.text()).match(/name="transaction" value="([^"]+)"/)![1]!;
  expect(
    (
      await f.post(
        "/oauth/consent",
        { transaction, decision: "allow" },
        {
          cookie,
          origin: config.publicUrl,
        },
      )
    ).status,
  ).toBe(302);
  const callback = await f.get(`/oauth/callback?state=${transaction}&code=upstream-code`, {
    cookie,
  });
  const redirect = new URL(callback.headers.get("location")!);
  expect(redirect.searchParams.get("state")).toBe("sdk-state");
  expect(
    await auth(provider, { ...options, authorizationCode: redirect.searchParams.get("code")! }),
  ).toBe("AUTHORIZED");
  expect(tokens?.access_token).toBeTruthy();
  const client = new Client({ name: "SDK integration test", version: "1.0.0" });
  try {
    const transport = new StreamableHTTPClientTransport(new URL(f.oauth.resource), {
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
    const pattern = (repoView!.inputSchema.properties!.repo as { pattern: string }).pattern;
    expect(typeof pattern).toBe("string");
    const repoPattern = new RegExp(pattern);
    expect(repoPattern.test("alice/demo")).toBe(true);
    expect(repoPattern.test("invalid repo")).toBe(false);
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.inputSchema.properties).toBeDefined();
      expect(tool.inputSchema.properties).not.toHaveProperty("host");
    }
    const result = await client.callTool({ name: "repo_view", arguments: { repo: "alice/demo" } });
    expect(result.isError).toBe(false);
    expect(JSON.stringify(result)).toContain("alice/demo");
  } finally {
    await client.close();
  }
});

test("Forgejo login issues independent MCP tokens, rejects replay, and revokes the whole grant", async () => {
  const f = fixture();
  const { tokens, clientId, tokenForm } = await f.login();
  expect(JSON.stringify(tokens)).not.toContain("forgejo-user-secret");
  expect(JSON.stringify(tokens)).not.toContain("forgejo-refresh-secret");
  const user = await f.oauth.authenticate(
    new Request("https://mcp.example/mcp", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    }),
  );
  expect(user).toMatchObject({
    identity: { id: "1", login: "alice" },
    forgejoToken: "forgejo-user-secret",
  });
  expect((await f.post("/oauth/token", tokenForm)).status).toBe(400);
  expect(
    (await f.post("/oauth/token", { ...tokenForm, resource: "https://other.example/mcp" })).status,
  ).toBe(400);
  expect(
    (await f.post("/oauth/revoke", { token: tokens.access_token, client_id: clientId })).status,
  ).toBe(200);
  expect((await f.get("/mcp", { authorization: `Bearer ${tokens.access_token}` })).status).toBe(
    401,
  );
  expect(
    (
      await f.post("/oauth/token", {
        grant_type: "refresh_token",
        client_id: clientId,
        resource: f.oauth.resource,
        refresh_token: tokens.refresh_token,
      })
    ).status,
  ).toBe(400);
});

test("PKCE, browser binding, explicit consent, resource and redirect validation are enforced", async () => {
  const f = fixture(),
    clientId = await f.register(),
    { transaction, cookie } = await f.start(clientId);
  expect(
    (
      await f.post(
        "/oauth/consent",
        { transaction, decision: "allow" },
        { origin: config.publicUrl },
      )
    ).status,
  ).toBe(400);
  expect(
    (await f.get(`/oauth/callback?state=${transaction}&code=unexpected`, { cookie })).status,
  ).toBe(400);
  const denied = await f.post(
    "/oauth/consent",
    { transaction, decision: "deny" },
    { cookie, origin: config.publicUrl },
  );
  expect(new URL(denied.headers.get("location")!).searchParams.get("error")).toBe("access_denied");
  const basic = {
    client_id: clientId,
    resource: f.oauth.resource,
    response_type: "code",
    redirect_uri: "http://127.0.0.1:4567/callback",
    code_challenge: challenge,
  };
  expect(
    (
      await f.get(
        `/oauth/authorize?${new URLSearchParams({ ...basic, code_challenge_method: "plain" })}`,
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await f.get(
        `/oauth/authorize?${new URLSearchParams({ ...basic, code_challenge_method: "S256", redirect_uri: "https://attacker.example" })}`,
      )
    ).status,
  ).toBe(400);
  const first = await f.start(clientId);
  await f.post(
    "/oauth/consent",
    { transaction: first.transaction, decision: "allow" },
    { cookie: first.cookie, origin: config.publicUrl },
  );
  expect(
    (await f.get(`/oauth/callback?state=${first.transaction}&code=upstream-code`)).status,
  ).toBe(400);
  const callback = await f.get(`/oauth/callback?state=${first.transaction}&code=upstream-code`, {
    cookie: first.cookie,
  });
  const code = new URL(callback.headers.get("location")!).searchParams.get("code")!;
  const form = {
    grant_type: "authorization_code",
    client_id: clientId,
    code,
    resource: f.oauth.resource,
    redirect_uri: basic.redirect_uri,
  };
  expect((await f.post("/oauth/token", { ...form, code_verifier: "b".repeat(43) })).status).toBe(
    400,
  );
  const otherClient = await f.register();
  expect(
    (await f.post("/oauth/token", { ...form, code_verifier: verifier, client_id: otherClient }))
      .status,
  ).toBe(400);
  expect((await f.post("/oauth/token", { ...form, code_verifier: verifier })).status).toBe(200);
});

test("refresh rotates MCP tokens, rejects concurrent replay, and cannot widen scopes", async () => {
  const f = fixture(),
    { clientId, tokens } = await f.login("forgejo:read");
  const form = {
    grant_type: "refresh_token",
    client_id: clientId,
    resource: f.oauth.resource,
    refresh_token: tokens.refresh_token,
  };
  expect((await f.post("/oauth/token", { ...form, scope: "forgejo:write" })).status).toBe(400);
  const responses = await Promise.all([f.post("/oauth/token", form), f.post("/oauth/token", form)]);
  expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);
  const rotated = await responses.find((response) => response.status === 200)!.json();
  expect(rotated.refresh_token).not.toBe(tokens.refresh_token);
  expect(rotated.scope).toBe("forgejo:read");
  expect((await f.get("/mcp", { authorization: `Bearer ${rotated.access_token}` })).status).toBe(
    401,
  );
});

test("parallel calls share one upstream refresh without sharing another user's credentials", async () => {
  const f = fixture({}, 1),
    { tokens } = await f.login();
  const request = () =>
    new Request("https://mcp.example/mcp", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
  const users = await Promise.all([
    f.oauth.authenticate(request()),
    f.oauth.authenticate(request()),
  ]);
  expect(users.every((user) => user?.identity.login === "alice")).toBe(true);
  expect(f.counts().refreshes).toBe(1);
});

test("HTTP MCP tools use the shared core and signed per-user mutation approvals", async () => {
  const f = fixture(),
    first = await f.login();
  const initialized = await f.rpc(first.tokens.access_token, "initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "test", version: "1" },
  });
  expect(initialized.serverInfo.name).toBe("forgejo");
  const tools = await f.rpc(first.tokens.access_token, "tools/list");
  const names = tools.tools.map((tool: { name: string }) => tool.name);
  expect(names).toContain("repo_view");
  expect(names).toContain("repo_delete");
  expect(names).not.toContain("pr_checkout");
  expect(names).not.toContain("api");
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
  const view = await f.rpc(first.tokens.access_token, "tools/call", {
    name: "repo_view",
    arguments: { repo: "alice/demo" },
  });
  expect(view.structuredContent.status).toBe("success");
  const rejected = await f.rpc(first.tokens.access_token, "tools/call", {
    name: "repo_view",
    arguments: { repo: "alice/demo", host: "https://attacker.example" },
  });
  expect(rejected.isError).toBe(true);
  const planned = await f.rpc(first.tokens.access_token, "tools/call", {
    name: "repo_delete",
    arguments: { repo: "alice/demo" },
  });
  const outcome = planned.structuredContent as CommandOutcome;
  expect(outcome.error?.code).toBe("approval.required");
  expect(f.counts().writes).toBe(0);
  const approval = outcome.next_steps.find((step) => step.action === "approve")!;
  if (approval.action !== "approve") throw new Error("Missing approval");
  const second = await f.login(undefined, "bob-code");
  expect(
    await f.oauth.authenticate(
      new Request("https://mcp.example/mcp", {
        headers: { authorization: `Bearer ${second.tokens.access_token}` },
      }),
    ),
  ).toMatchObject({ identity: { id: "2", login: "bob" }, forgejoToken: "bob-user-secret" });
  const crossUser = await f.rpc(second.tokens.access_token, "tools/call", {
    name: "repo_delete",
    arguments: { repo: "alice/demo", _approval: approval.grant },
  });
  expect(crossUser.structuredContent.error.code).toBe("approval.required");
  expect(f.counts().writes).toBe(0);
  const executed = await f.rpc(first.tokens.access_token, "tools/call", {
    name: "repo_delete",
    arguments: { repo: "alice/demo", _approval: approval.grant },
  });
  expect(executed.structuredContent.status).toBe("success");
  expect(f.counts().writes).toBe(1);
});

test("HTTP MCP exploration tools read repository files through the core api command", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  const tools = await f.rpc(tokens.access_token, "tools/list");
  const names = tools.tools.map((tool: { name: string }) => tool.name);
  for (const name of ["repo_branches", "repo_tags", "repo_ls", "repo_tree", "repo_file"])
    expect(names).toContain(name);
  const call = async (name: string, args: Record<string, unknown>) =>
    (await f.rpc(tokens.access_token, "tools/call", { name, arguments: args }))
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
  const f = fixture(),
    { tokens } = await f.login("forgejo:read");
  const discovered = await f.modern(tokens.access_token, "server/discover");
  expect(discovered.status).toBe(200);
  expect(discovered.body.result.supportedVersions).toContain("2026-07-28");
  expect(discovered.body.result.capabilities.tools).toBeDefined();
  const listed = await f.modern(tokens.access_token, "tools/list");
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
  const called = await f.modern(tokens.access_token, "tools/call", {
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
        Authorization: `Bearer ${tokens.access_token}`,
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

test("read-only policy hides writes and rejects direct calls to them", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  const tools = await f.rpc(tokens.access_token, "tools/list");
  expect(
    tools.tools.every(
      (tool: { annotations: { readOnlyHint: boolean } }) => tool.annotations.readOnlyHint,
    ),
  ).toBe(true);
  const direct = await f.rpc(tokens.access_token, "tools/call", {
    name: "repo_delete",
    arguments: { repo: "alice/demo" },
  });
  expect(direct.isError).toBe(true);
  expect(f.counts().writes).toBe(0);
});

test("HTTP rejects hostile origins, oversized bodies, invalid hosts and registration floods", async () => {
  const f = fixture();
  expect((await f.get("/mcp", { origin: "https://attacker.example" })).status).toBe(403);
  expect((await f.get("/mcp", { host: "attacker.example" })).status).toBe(421);
  expect(
    (
      await f.app(
        new Request("https://mcp.example/mcp", {
          method: "POST",
          body: "x".repeat(1024 * 1024 + 1),
        }),
      )
    ).status,
  ).toBe(413);
  for (let i = 0; i < 30; i++) await f.register();
  expect(
    (await f.app(new Request("https://mcp.example/oauth/register", { method: "POST" }))).status,
  ).toBe(429);
});

test("encrypted OAuth state survives reopening and detects the wrong encryption key", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forgejo-oauth-test-"));
  directories.push(directory);
  const path = join(directory, "oauth.sqlite"),
    key = config.encryptionKey;
  const store = new OAuthStore(path, key);
  store.put("grant", "test-user", { token: "sensitive-forgejo-token" }, Date.now() + 60_000);
  store.close();
  expect((await readFile(path)).includes(Buffer.from("sensitive-forgejo-token"))).toBe(false);
  const reopened = new OAuthStore(path, key);
  stores.push(reopened);
  expect(reopened.get<{ token: string }>("grant", "test-user")).toEqual({
    token: "sensitive-forgejo-token",
  });
  expect(() => new OAuthStore(path, randomBytes(32).toString("base64"))).toThrow();
});

test("configuration accepts one explicit Forgejo host and requires secrets", () => {
  expect(() => readConfig({})).toThrow("MCP_PUBLIC_URL");
  expect(
    readConfig({
      MCP_PUBLIC_URL: "https://mcp.example",
      FORGEJO_HOST: "https://forgejo.example",
      FORGEJO_OAUTH_CLIENT_ID: "id",
      FORGEJO_OAUTH_CLIENT_SECRET: "secret",
      MCP_ENCRYPTION_KEY: config.encryptionKey,
    }).readOnly,
  ).toBe(true);
});

const tasksCapability = { extensions: { "io.modelcontextprotocol/tasks": {} } };

test("watch_pr is offered only to requests that declare the tasks extension", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  const discovered = await f.modern(tokens.access_token, "server/discover");
  expect(discovered.body.result.capabilities.extensions).toEqual({
    "io.modelcontextprotocol/tasks": {},
  });
  const names = async (capabilities: Record<string, unknown>) =>
    (await f.modern(tokens.access_token, "tools/list", {}, capabilities)).body.result.tools.map(
      (tool: { name: string }) => tool.name,
    );
  expect(await names({})).not.toContain("watch_pr");
  expect(await names(tasksCapability)).toContain("watch_pr");
  const legacy = await f.rpc(tokens.access_token, "tools/list");
  expect(legacy.tools.map((tool: { name: string }) => tool.name)).not.toContain("watch_pr");
  const tool = (
    await f.modern(tokens.access_token, "tools/list", {}, tasksCapability)
  ).body.result.tools.find((item: { name: string }) => item.name === "watch_pr");
  expect(tool.annotations.readOnlyHint).toBe(true);
  expect(tool.inputSchema.required).toEqual(["repo", "pr"]);
  expect(tool.inputSchema.properties).toMatchObject({
    failFast: { type: "boolean", default: false },
    requiredOnly: { type: "boolean", default: false },
    timeoutMinutes: { type: "integer", minimum: 1, maximum: 120, default: 30 },
  });

  const required = { requiredCapabilities: tasksCapability };
  const call = await f.modern(tokens.access_token, "tools/call", {
    name: "watch_pr",
    arguments: { repo: "alice/demo", pr: 7 },
  });
  expect(call.body.error).toMatchObject({ code: -32021, data: required });
  for (const method of ["tasks/get", "tasks/cancel"]) {
    const denied = await f.modern(tokens.access_token, method, { taskId: "anything" });
    expect(denied.body.error).toMatchObject({ code: -32021, data: required });
  }
});

test("watch_pr returns a durable task for running CI and completes it on tasks/get", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success", target_url: "https://forgejo.example/run/1" },
    { context: "test", status: "pending" },
  ];
  const created = await f.modern(
    tokens.access_token,
    "tools/call",
    { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
    tasksCapability,
  );
  expect(created.status).toBe(200);
  const task = created.body.result;
  expect(task).toMatchObject({
    resultType: "task",
    status: "working",
    ttlMs: 90 * 60_000,
    pollIntervalMs: 10_000,
  });
  expect(task.taskId).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
  expect(Number.isNaN(Date.parse(task.createdAt))).toBe(false);
  expect(Number.isNaN(Date.parse(task.lastUpdatedAt))).toBe(false);

  const get = () =>
    f.modern(tokens.access_token, "tasks/get", { taskId: task.taskId }, tasksCapability);
  const working = (await get()).body.result;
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
});

test("watch_pr answers directly when CI has already finished, and reports tool errors", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [{ context: "build", status: "success" }];
  const call = (args: Record<string, unknown>) =>
    f.modern(
      tokens.access_token,
      "tools/call",
      { name: "watch_pr", arguments: args },
      tasksCapability,
    );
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

test("tasks are private to their owner, cancellable, and survive reopening and token rotation", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forgejo-tasks-test-"));
  directories.push(directory);
  const path = join(directory, "oauth.sqlite");
  const first = fixture({ readOnly: true }, 3600, path),
    alice = await first.login("forgejo:read");
  first.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
  const watch = async () =>
    (
      await first.modern(
        alice.tokens.access_token,
        "tools/call",
        { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
        tasksCapability,
      )
    ).body.result.taskId as string;
  const kept = await watch(),
    cancelled = await watch();

  const bob = await first.login("forgejo:read", "bob-code");
  for (const method of ["tasks/get", "tasks/cancel"]) {
    for (const taskId of [kept, "unknown-task"]) {
      const foreign = await first.modern(
        bob.tokens.access_token,
        method,
        { taskId },
        tasksCapability,
      );
      expect(foreign.body.error.code).toBe(-32602);
    }
  }

  const cancel = await first.modern(
    alice.tokens.access_token,
    "tasks/cancel",
    { taskId: cancelled },
    tasksCapability,
  );
  expect(cancel.body.error).toBeUndefined();
  expect(cancel.body.result.resultType).toBe("complete");
  first.store.close();

  const second = fixture({ readOnly: true }, 3600, path);
  second.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
  const rotated = await second.post("/oauth/token", {
    grant_type: "refresh_token",
    client_id: alice.clientId,
    resource: second.oauth.resource,
    refresh_token: alice.tokens.refresh_token,
  });
  expect(rotated.status).toBe(200);
  const token = (await rotated.json()).access_token as string;
  expect(token).not.toBe(alice.tokens.access_token);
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
});

test("a push to the pull request supersedes a running watch", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
  const { taskId } = (
    await f.modern(
      tokens.access_token,
      "tools/call",
      { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
      tasksCapability,
    )
  ).body.result;
  f.ci.head = "beef002";
  f.ci.statuses.beef002 = [{ context: "build", status: "success" }];
  const done = (await f.modern(tokens.access_token, "tasks/get", { taskId }, tasksCapability)).body
    .result;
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
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success" },
    { context: "test", status: "pending" },
  ];
  const watch = async () =>
    (
      await f.modern(
        tokens.access_token,
        "tools/call",
        { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, timeoutMinutes: 1 } },
        tasksCapability,
      )
    ).body.result as { taskId: string; ttlMs: number };
  const seen = await watch(),
    failing = await watch();
  expect(seen.ttlMs).toBe(61 * 60_000);
  const get = async (taskId: string) =>
    (await f.modern(tokens.access_token, "tasks/get", { taskId }, tasksCapability)).body.result;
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

test("tasks stop resolving once their ttl passes and the maintenance prune deletes them", async () => {
  const f = fixture({ readOnly: true }),
    alice = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [{ context: "build", status: "pending" }];
  const watch = async (timeoutMinutes: number) =>
    (
      await f.modern(
        alice.tokens.access_token,
        "tools/call",
        { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, timeoutMinutes } },
        tasksCapability,
      )
    ).body.result.taskId as string;
  const short = await watch(1),
    long = await watch(120);
  const get = (token: string, taskId: string) =>
    f.modern(token, "tasks/get", { taskId }, tasksCapability);
  let token = "";
  try {
    // One minute past the short watch's ttl of 61 minutes, before any prune has run.
    setSystemTime(Date.now() + 62 * 60_000);
    const rotated = await f.post("/oauth/token", {
      grant_type: "refresh_token",
      client_id: alice.clientId,
      resource: f.oauth.resource,
      refresh_token: alice.tokens.refresh_token,
    });
    expect(rotated.status).toBe(200);
    token = (await rotated.json()).access_token as string;
    expect((await get(token, short)).body.error.code).toBe(-32602);
    expect((await get(token, long)).body.result.status).toBe("working");
    f.store.prune();
  } finally {
    setSystemTime();
  }
  // Back before the expiry, only a deleted row can still be unknown.
  expect((await get(token, short)).body.error.code).toBe(-32602);
  expect((await get(token, long)).body.result.status).toBe("working");
});

test("watch_pr failFast ends a task on the first failing check", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "pending" },
    { context: "test", status: "pending" },
  ];
  const created = await f.modern(
    tokens.access_token,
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
  const completed = (await f.modern(tokens.access_token, "tasks/get", { taskId }, tasksCapability))
    .body.result;
  expect(completed.status).toBe("completed");
  expect(completed.result.structuredContent).toMatchObject({
    outcome: "failure",
    failFast: true,
    failed: ["build"],
    pending: ["test"],
  });
});

test("watch_pr requiredOnly considers only the base branch's required checks", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.base = "release/1.x";
  f.ci.protection = { enable_status_check: true, status_check_contexts: ["ci/*", "deploy"] };
  f.ci.statuses.c0ffee1 = [
    { context: "ci/build", status: "pending" },
    { context: "lint", status: "failure" },
  ];
  const arguments_ = { repo: "alice/demo", pr: 7, requiredOnly: true, failFast: true };
  const created = await f.modern(
    tokens.access_token,
    "tools/call",
    { name: "watch_pr", arguments: arguments_ },
    tasksCapability,
  );
  const { taskId } = created.body.result;
  expect(created.body.result.status).toBe("working");
  const get = async () =>
    (await f.modern(tokens.access_token, "tasks/get", { taskId }, tasksCapability)).body.result;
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
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "pending" },
    { context: "lint", status: "failure" },
  ];
  const call = async () =>
    (
      await f.modern(
        tokens.access_token,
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
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success" },
    { context: "lint", status: "failure" },
  ];
  f.ci.protection = { enable_status_check: true, status_check_contexts: [] };
  const result = (
    await f.modern(
      tokens.access_token,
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
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [
    ...Array.from({ length: 119 }, (_, index) => ({
      context: `job-${index}`,
      status: "success",
    })),
    { context: "last", status: "pending" },
  ];
  const result = (
    await f.modern(
      tokens.access_token,
      "tools/call",
      { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7 } },
      tasksCapability,
    )
  ).body.result;
  expect(result.taskId).toBeDefined();
});

test("a watch that cannot read Forgejo at its deadline times out with the checks it last saw", async () => {
  const f = fixture({ readOnly: true }),
    { tokens } = await f.login("forgejo:read");
  f.ci.statuses.c0ffee1 = [
    { context: "build", status: "success" },
    { context: "test", status: "pending" },
  ];
  const created = (
    await f.modern(
      tokens.access_token,
      "tools/call",
      { name: "watch_pr", arguments: { repo: "alice/demo", pr: 7, timeoutMinutes: 1 } },
      tasksCapability,
    )
  ).body.result as { taskId: string };
  const get = async () =>
    (await f.modern(tokens.access_token, "tasks/get", { taskId: created.taskId }, tasksCapability))
      .body.result;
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
