import { afterEach, expect, setSystemTime, test } from "bun:test";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectForgejo, type FetchAdapter } from "@wyattjoh/forgejo";
import {
  AuthFailure,
  ForgejoEvents,
  TaskDatabase,
  createApp,
  type AuthFailureKind,
  type McpAuth,
  type McpConfig,
} from "@wyattjoh/forgejo-mcp";

const secret = "forgejo-webhook-secret";
const encryptionKey = randomBytes(32).toString("base64");
const swagger = await Bun.file(new URL("../swagger.v1.json", import.meta.url)).text();
const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  setSystemTime();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const config: McpConfig = {
  forgejoHost: "https://forgejo.example",
  publicUrl: "https://mcp.example",
  clerkFrontendApi: "https://clerk.example",
  clerkPublishableKey: "",
  forgejoExchangeClientId: "",
  forgejoExchangeClientSecret: "",
  forgejoExchangeSource: "",
  approvalKey: randomBytes(32).toString("base64"),
  encryptionKey,
  databasePath: ":memory:",
  webhookSecret: secret,
  listenHost: "127.0.0.1",
  port: 3000,
  allowedOrigins: ["https://mcp.example"],
  allowedUsers: [],
  readOnly: true,
};
const users: Record<string, { id: number; login: string }> = {
  alice: { id: 1, login: "alice" },
  eve: { id: 3, login: "eve" },
};

type Status = { id: number; context: string; status: string };
type Json = Record<string, any>;

/** The MCP app over a fake Forgejo where alice can read alice/demo and eve cannot. */
function fixture({ path = ":memory:", configured = true, publicUrl = config.publicUrl } = {}) {
  const store = new TaskDatabase(path, encryptionKey);
  cleanups.push(() => store.close());
  const state = {
    readers: ["alice"],
    head: "head-1",
    statuses: [] as Status[],
    down: false,
    actions: true,
    reads: [] as string[],
    failure: undefined as AuthFailureKind | undefined,
  };
  const fetchAdapter: FetchAdapter = async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/api/v1/version")) return Response.json({ version: "17.0.2" });
    if (url.pathname.endsWith("/swagger.v1.json")) return new Response(swagger);
    const login = new Headers(init?.headers).get("authorization")!.replace(/^(token|Bearer) /i, "");
    if (url.pathname === "/api/v1/user") return Response.json(users[login]);
    state.reads.push(url.pathname);
    if (state.down) return Response.json({ message: "down" }, { status: 500 });
    const base = "/api/v1/repos/alice/demo";
    if (!state.readers.includes(login) || !url.pathname.startsWith(base))
      return Response.json({ message: "not found" }, { status: 404 });
    if (url.pathname === base) return Response.json({ id: 42, full_name: "alice/demo" });
    if (state.actions && url.pathname === `${base}/actions/runs`)
      return Response.json({ workflow_runs: [], total_count: 0 });
    if (url.pathname === `${base}/pulls`) return Response.json([]);
    if (url.pathname === `${base}/pulls/7`)
      return Response.json({ number: 7, head: { sha: state.head }, base: { ref: "main" } });
    if (url.pathname === `${base}/commits/${state.head}/status`)
      return Response.json({ statuses: state.statuses });
    return Response.json({ message: "not found" }, { status: 404 });
  };
  const auth: McpAuth = {
    handle: async () => undefined,
    authenticate: async (request) => {
      if (state.failure) throw new AuthFailure(state.failure);
      const login = request.headers.get("authorization")?.replace("Bearer ", "") ?? "";
      const user = users[login];
      if (!user) throw new AuthFailure("unauthenticated");
      return {
        subject: login,
        clientId: "client",
        scopes: ["forgejo:read"],
        identity: { id: String(user.id), login } as never,
        forgejoToken: login,
      };
    },
    challenge: () => new Response("unauthorized", { status: 401 }),
  };
  const events = new ForgejoEvents({
    forgejoHost: config.forgejoHost,
    webhookSecret: secret,
    log: store.events,
    connect: (options) => connectForgejo({ ...options, fetch: fetchAdapter }),
    checkIntervalMs: 10,
  });
  cleanups.push(() => events.close());
  const app = createApp(
    { ...config, publicUrl },
    auth,
    store.tasks,
    undefined,
    configured ? events : undefined,
  );
  const deliver = (event: string, payload: unknown, signature?: string) => {
    const body = JSON.stringify(payload, null, 2);
    return app(
      new Request("https://mcp.example/webhooks/forgejo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forgejo-Event": event,
          "X-Forgejo-Signature":
            signature ?? createHmac("sha256", secret).update(body).digest("hex"),
        },
        body,
      }),
    );
  };
  const call = (
    method: string,
    params: Json = {},
    { user = "alice", signal }: { user?: string; signal?: AbortSignal } = {},
  ) => app(mcpRequest("https://mcp.example/mcp", method, params, user, signal));
  const rpc = async (method: string, params: Json = {}, user = "alice"): Promise<Json> =>
    (await (await call(method, params, { user })).json()) as Json;
  /** Polls once; the first poll with no cursor only answers where to start. */
  const poll = async (name: string, args: Json, cursor: string | null = null, extra: Json = {}) => {
    const answer = await rpc("events/poll", { name, arguments: args, cursor, ...extra });
    expect(answer.error).toBeUndefined();
    return answer.result as Json;
  };
  return { app, events, store, state, deliver, call, rpc, poll };
}

function mcpRequest(url: string, method: string, params: Json, user: string, signal?: AbortSignal) {
  return new Request(url, {
    method: "POST",
    ...(signal ? { signal } : {}),
    headers: {
      Authorization: `Bearer ${user}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": method,
      ...(params.name ? { "Mcp-Name": params.name } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "events-test", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": {
            extensions: { "io.modelcontextprotocol/events": {} },
          },
        },
      },
    }),
  });
}

/** Reads JSON-RPC messages off an SSE response one at a time. */
function messages(response: Response) {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  return async (): Promise<Json | undefined> => {
    for (;;) {
      const end = buffer.indexOf("\n\n");
      if (end !== -1) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = frame.split("\n").find((line) => line.startsWith("data:"));
        const text = data?.slice(5).trim();
        if (text) return JSON.parse(text) as Json;
        continue;
      }
      const next = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (next.done) return undefined;
      buffer += next.value;
    }
  };
}

const repository = { id: 42, full_name: "alice/demo", private: true };
let runId = 100;
/** A workflow_run_* delivery as Forgejo 17 sends it, triggered by pull request 7 by default. */
function run(status: string, overrides: Json = {}) {
  runId++;
  return {
    action: "run_completed",
    run: {
      id: runId,
      title: "Add feature",
      repository,
      workflow_id: "ci.yml",
      index_in_repo: 12,
      ScheduleID: 0,
      prettyref: "#7",
      commit_sha: "head-1",
      event: "pull_request",
      event_payload: JSON.stringify({ number: 7, pull_request: { head: { sha: "head-1" } } }),
      trigger_event: "pull_request",
      status,
      started: "2026-12-22T10:00:00Z",
      stopped: null,
      updated: "2026-12-22T10:01:00Z",
      html_url: `https://forgejo.example/alice/demo/actions/runs/${runId}`,
      ...overrides,
    },
  };
}
const pushed = { prettyref: "feature", event: "push", trigger_event: "push", event_payload: "{}" };
function closed(merged: boolean, action = "closed") {
  return {
    action,
    number: 7,
    pull_request: {
      number: 7,
      title: "Add feature",
      html_url: "https://forgejo.example/alice/demo/pulls/7",
      merged,
      merge_commit_sha: merged ? "merge-1" : null,
      closed_at: "2026-12-22T11:00:00Z",
      head: { ref: "feature", sha: "head-1" },
      base: { ref: "main", sha: "base-1" },
    },
    repository,
  };
}
const pullUrl = "https://forgejo.example/alice/demo/pulls/7";
/** A submitted review as Forgejo 17 sends it, under X-Forgejo-Event pull_request_approved and so on. */
function review(kind: "approved" | "rejected" | "comment", content = "Looks good") {
  return {
    ...closed(false, "reviewed"),
    requested_reviewer: { login: "bob" },
    sender: { login: "bob" },
    commit_id: "",
    review: { type: `pull_request_review_${kind}`, content },
  };
}
/** An issue_comment delivery, which Forgejo sends for issues and pull requests alike. */
function comment(overrides: Json = {}) {
  return {
    action: "created",
    issue: { number: 7, title: "Add feature" },
    comment: {
      id: 55,
      html_url: `${pullUrl}#issuecomment-55`,
      body: "Please rebase",
      created_at: "2026-12-22T10:30:00Z",
      user: { login: "carol" },
    },
    repository,
    sender: { login: "carol" },
    is_pull: true,
    ...overrides,
  };
}
const reviews = "pull_request.review_submitted";
const activity = "pull_request.activity";
const runs = "workflow_run.status_changed";
const checks = "pull_request.checks_completed";
const repo = "alice/demo";

test("events and the webhook route exist only when a webhook secret is configured", async () => {
  const on = fixture();
  const discovered = await on.rpc("server/discover");
  expect(discovered.result.capabilities.extensions).toHaveProperty([
    "io.modelcontextprotocol/events",
  ]);
  const { events } = (await on.rpc("events/list")).result;
  expect(events.map((event: Json) => [event.name, event.delivery.toSorted()])).toEqual([
    [runs, ["poll", "push"]],
    [checks, ["poll", "push"]],
    ["pull_request.closed", ["poll", "push"]],
    [reviews, ["poll", "push"]],
    [activity, ["poll", "push"]],
  ]);
  const off = fixture({ configured: false });
  expect((await off.rpc("server/discover")).result.capabilities.extensions).not.toHaveProperty([
    "io.modelcontextprotocol/events",
  ]);
  expect((await off.rpc("events/list")).error.code).toBe(-32601);
  expect((await off.deliver("workflow_run_success", run("success"))).status).not.toBe(204);
});

test("only correctly signed deliveries are accepted", async () => {
  const f = fixture();
  const start = await f.poll(runs, { repo });
  for (const signature of ["", "nonsense", "0".repeat(64)])
    expect((await f.deliver("workflow_run_success", run("success"), signature)).status).toBe(401);
  expect((await f.poll(runs, { repo }, start.cursor)).events).toEqual([]);
  // Forgejo's Test Delivery button sends a push event.
  expect((await f.deliver("push", { ref: "refs/heads/main" })).status).toBe(204);
  expect((await f.deliver("workflow_run_success", { run: {} })).status).toBe(422);
  const response = await f.app(new Request("https://mcp.example/webhooks/forgejo"));
  expect(response.status).toBe(405);
});

test("polling returns finished runs once, in order, with redeliveries dropped", async () => {
  const f = fixture();
  const first = run("failure");
  await f.deliver("workflow_run_failure", run("failure"));
  const start = await f.poll(runs, { repo });
  expect(start.events).toEqual([]);
  await f.deliver("workflow_run_running", run("running"));
  await f.deliver("workflow_run_failure", first);
  await f.deliver("workflow_run_failure", first);
  await f.deliver("workflow_run_cancelled", run("cancelled"));
  await f.deliver("action_run_failure", { action: "failure", run: first.run });
  const page = await f.poll(runs, { repo }, start.cursor);
  expect(page.events.map((event: Json) => event.data.status)).toEqual(["failure", "cancelled"]);
  expect(page.events[0]).toMatchObject({
    name: runs,
    timestamp: "2026-12-22T10:01:00.000Z",
    data: { repo, pr: 7, run_id: first.run.id, workflow: "ci.yml", sha: "head-1" },
  });
  expect((await f.poll(runs, { repo }, page.cursor)).events).toEqual([]);
  const one = await f.poll(runs, { repo }, start.cursor, { maxEvents: 1 });
  expect([one.events.length, one.hasMore]).toEqual([1, true]);
  expect((await f.poll(runs, { repo }, one.cursor)).events[0].data.status).toBe("cancelled");
});

test("runs are filtered by pull request, workflow, status and repository", async () => {
  const f = fixture();
  const { cursor } = await f.poll(runs, { repo });
  await f.deliver("workflow_run_success", run("success"));
  await f.deliver("workflow_run_success", run("success", { workflow_id: "lint.yml" }));
  await f.deliver("workflow_run_running", run("running"));
  await f.deliver("workflow_run_success", run("success", { ...pushed, workflow_id: "deploy.yml" }));
  // A pull_request_target run executes on the base branch; its payload names the pull request.
  await f.deliver(
    "workflow_run_success",
    run("success", {
      workflow_id: "target.yml",
      prettyref: "main",
      commit_sha: "base-1",
      trigger_event: "pull_request_target",
    }),
  );
  await f.deliver(
    "workflow_run_success",
    run("success", { repository: { id: 99, full_name: "alice/demo" } }),
  );
  const workflows = async (args: Json) =>
    (await f.poll(runs, { repo, ...args }, cursor)).events.map(
      (event: Json) => event.data.workflow,
    );
  expect(await workflows({})).toEqual(["ci.yml", "lint.yml", "deploy.yml", "target.yml"]);
  expect(await workflows({ pr: 7 })).toEqual(["ci.yml", "lint.yml", "target.yml"]);
  expect(await workflows({ pr: 8 })).toEqual([]);
  expect(await workflows({ workflow: "lint.yml" })).toEqual(["lint.yml"]);
  expect(await workflows({ statuses: ["running"] })).toEqual(["ci.yml"]);
});

test("closing a pull request reports whether it was merged", async () => {
  const f = fixture();
  const { cursor } = await f.poll("pull_request.closed", { repo, pr: 7 });
  await f.deliver("pull_request", closed(false, "opened"));
  await f.deliver("pull_request", closed(false));
  await f.deliver("pull_request", closed(true));
  const { events } = await f.poll("pull_request.closed", { repo, pr: 7 }, cursor);
  expect(events.map(({ data }: Json) => [data.merged, data.merge_commit_sha])).toEqual([
    [false, null],
    [true, "merge-1"],
  ]);
  expect(events[0].timestamp).toBe("2026-12-22T11:00:00.000Z");
});

test("submitted reviews report their state, author and a bounded body", async () => {
  const f = fixture();
  const { cursor } = await f.poll(reviews, { repo });
  await f.deliver("pull_request_approved", review("approved"));
  await f.deliver("pull_request_rejected", review("rejected", "x".repeat(3_000)));
  await f.deliver("pull_request_comment", review("comment", ""));
  await f.deliver("issue_comment", comment());
  const { events } = await f.poll(reviews, { repo }, cursor);
  expect(events.map(({ data }: Json) => data.state)).toEqual([
    "approved",
    "changes_requested",
    "commented",
  ]);
  expect(events[0].data).toEqual({
    repo,
    pr: 7,
    title: "Add feature",
    state: "approved",
    author: "bob",
    body: "Looks good",
    body_truncated: false,
    sha: "head-1",
    url: pullUrl,
  });
  expect([events[1].data.body.length, events[1].data.body_truncated]).toEqual([2_000, true]);
  await f.deliver("pull_request_approved", { ...review("approved"), number: 8 });
  expect((await f.poll(reviews, { repo, pr: 7 }, cursor)).events).toHaveLength(3);
  expect((await f.poll(reviews, { repo }, cursor)).events).toHaveLength(4);
  expect((await f.deliver("pull_request_approved", { review: {} })).status).toBe(422);
});

test("activity reports finished runs, reviews, comments and closing in one feed", async () => {
  const f = fixture();
  const { cursor } = await f.poll(activity, { repo, pr: 7 });
  await f.deliver("workflow_run_running", run("running"));
  await f.deliver("workflow_run_failure", run("failure"));
  // A push run names no pull request: the one on the head commit counts, the other does not.
  await f.deliver("workflow_run_success", run("success", { ...pushed, workflow_id: "push.yml" }));
  await f.deliver("workflow_run_success", run("success", { ...pushed, commit_sha: "elsewhere" }));
  await f.deliver("pull_request_comment", review("comment"));
  await f.deliver("issue_comment", comment());
  await f.deliver("issue_comment", comment({ action: "edited" }));
  await f.deliver("issue_comment", comment({ is_pull: false }));
  await f.deliver("issue_comment", comment({ issue: { number: 8, title: "Other" } }));
  await f.deliver("pull_request", closed(true));
  const { events } = await f.poll(activity, { repo, pr: 7 }, cursor);
  expect(events.map(({ data }: Json) => [data.type, data.pr])).toEqual([
    ["workflow_run", 7],
    ["workflow_run", 7],
    ["review", 7],
    ["comment", 7],
    ["closed", 7],
  ]);
  expect(events[1].data).toMatchObject({ workflow: "push.yml", status: "success" });
  expect(events[3]).toMatchObject({
    timestamp: "2026-12-22T10:30:00.000Z",
    data: { comment_id: 55, author: "carol", body: "Please rebase", body_truncated: false },
  });
  // Paging one stored event at a time reaches the same events, even past the skipped run.
  const paged: string[] = [];
  let page = await f.poll(activity, { repo, pr: 7 }, cursor, { maxEvents: 1 });
  for (; ; page = await f.poll(activity, { repo, pr: 7 }, page.cursor, { maxEvents: 1 })) {
    paged.push(...page.events.map((event: Json) => event.eventId));
    if (!page.hasMore) break;
  }
  expect(paged).toEqual(events.map((event: Json) => event.eventId));
});

test("activity leaves out runs when the subscriber cannot read Actions", async () => {
  const f = fixture();
  f.state.actions = false;
  const { cursor } = await f.poll(activity, { repo, pr: 7 });
  await f.deliver("workflow_run_success", run("success"));
  await f.deliver("issue_comment", comment());
  const reads = f.state.reads.length;
  const { events } = await f.poll(activity, { repo, pr: 7 }, cursor);
  expect(events.map(({ data }: Json) => data.type)).toEqual(["comment"]);
  expect(f.state.reads.length).toBe(reads);
});

test("a pull request's checks are summarized once all have finished", async () => {
  const f = fixture();
  const start = await f.poll(checks, { repo, pr: 7 });
  f.state.statuses = [
    { id: 1, context: "ci", status: "success" },
    { id: 2, context: "lint", status: "pending" },
  ];
  await f.deliver("workflow_run_success", run("success"));
  const waiting = await f.poll(checks, { repo, pr: 7 }, start.cursor);
  // The webhook precedes the commit status, so the cursor waits for the status to catch up.
  expect([waiting.events, waiting.cursor]).toEqual([[], start.cursor]);
  f.state.statuses[1] = { id: 3, context: "lint", status: "failure" };
  // A run on the pull request's branch reports to the same commit without naming the pull request.
  await f.deliver("workflow_run_failure", run("failure", pushed));
  const done = await f.poll(checks, { repo, pr: 7 }, waiting.cursor);
  expect(done.events).toHaveLength(1);
  expect(done.events[0].data).toEqual({
    repo,
    pr: 7,
    sha: "head-1",
    outcome: "failure",
    total: 2,
    failed: ["lint"],
  });
  // Another run that finished with the same statuses repeats the event id; a re-run does not.
  await f.deliver("workflow_run_success", run("success"));
  const same = await f.poll(checks, { repo, pr: 7 }, done.cursor);
  expect(same.events[0].eventId).toBe(done.events[0].eventId);
  f.state.statuses[1] = { id: 4, context: "lint", status: "success" };
  await f.deliver("workflow_run_success", run("success"));
  const rerun = await f.poll(checks, { repo, pr: 7 }, same.cursor);
  expect(rerun.events[0].data.outcome).toBe("success");
  expect(rerun.events[0].eventId).not.toBe(done.events[0].eventId);
});

test("checks still pending after the status lag wait for the next run without rereading", async () => {
  const f = fixture();
  const start = await f.poll(checks, { repo, pr: 7 });
  f.state.statuses = [{ id: 1, context: "slow", status: "pending" }];
  await f.deliver("workflow_run_success", run("success"));
  setSystemTime(new Date(Date.now() + 31_000));
  const waited = await f.poll(checks, { repo, pr: 7 }, start.cursor);
  expect(waited.events).toEqual([]);
  expect(waited.cursor).not.toBe(start.cursor);
  const reads = f.state.reads.length;
  await f.poll(checks, { repo, pr: 7 }, waited.cursor);
  expect(f.state.reads.length).toBe(reads);
});

test("runs for an outdated commit do not summarize the current one", async () => {
  const f = fixture();
  const { cursor } = await f.poll(checks, { repo, pr: 7 });
  f.state.head = "head-2";
  f.state.statuses = [{ id: 1, context: "ci", status: "success" }];
  await f.deliver("workflow_run_success", run("success"));
  expect((await f.poll(checks, { repo, pr: 7 }, cursor)).events).toEqual([]);
});

test("subscribing needs access to the repository, and invalid arguments are refused", async () => {
  const f = fixture();
  for (const [name, args] of [
    [runs, { repo }],
    [checks, { repo, pr: 7 }],
    ["pull_request.closed", { repo }],
    [reviews, { repo }],
    [activity, { repo, pr: 7 }],
  ] as const) {
    const poll = await f.rpc("events/poll", { name, arguments: args, cursor: null }, "eve");
    expect(poll.error.code).toBe(-32024);
    const stream = await f.rpc("events/stream", { name, arguments: args, cursor: null }, "eve");
    expect(stream.error.code).toBe(-32024);
  }
  const code = async (name: string, args: Json) =>
    (await f.rpc("events/poll", { name, arguments: args, cursor: null })).error.code;
  expect(await code(runs, { repo: "demo" })).toBe(-32602);
  expect(await code(runs, { repo, statuses: ["exploded"] })).toBe(-32602);
  expect(await code(checks, { repo })).toBe(-32602);
  expect(await code(activity, { repo })).toBe(-32602);
  expect(await code("nope", { repo })).toBe(-32023);
  f.state.down = true;
  expect([-32024, undefined]).not.toContain(await code(runs, { repo }));
});

test("cursors survive a restart, and pruned or foreign cursors report a gap", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forgejo-events-"));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "events.sqlite");
  const before = fixture({ path });
  const start = await before.poll(runs, { repo });
  await before.deliver("workflow_run_success", run("success"));
  const after = fixture({ path });
  const resumed = await after.poll(runs, { repo }, start.cursor);
  expect([resumed.events.length, resumed.truncated]).toEqual([1, false]);
  const foreign = await fixture().poll(runs, { repo }, resumed.cursor);
  expect([foreign.events, foreign.truncated]).toEqual([[], true]);
  setSystemTime(new Date(Date.now() + 25 * 60 * 60_000));
  after.store.prune();
  const gap = await after.poll(runs, { repo }, start.cursor);
  expect([gap.events, gap.truncated]).toEqual([[], true]);
  expect((await after.poll(runs, { repo }, resumed.cursor)).truncated).toBe(false);
});

test("event payloads are encrypted at rest", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forgejo-events-"));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "events.sqlite");
  const f = fixture({ path });
  await f.deliver("workflow_run_success", run("success", { title: "Secret launch" }));
  for (const suffix of ["", "-wal"]) {
    const stored = Bun.file(path + suffix);
    if (await stored.exists()) expect(await stored.text()).not.toContain("Secret launch");
  }
});

test("a stream pushes runs as they arrive and resumes from its cursor", async () => {
  const f = fixture();
  const client = new AbortController();
  const params = { name: runs, arguments: { repo, pr: 7 } };
  const response = await f.call("events/stream", { ...params, cursor: null }, client);
  expect(response.headers.get("content-type")).toStartWith("text/event-stream");
  const next = messages(response);
  const active = (await next())!;
  expect(active.method).toBe("notifications/events/active");
  await f.deliver("workflow_run_success", run("success"));
  const pushed = (await next())!;
  expect(pushed.method).toBe("notifications/events/event");
  expect(pushed.params.data).toMatchObject({ pr: 7, status: "success" });
  client.abort();
  await f.deliver("workflow_run_failure", run("failure"));
  const again = messages(
    await f.call("events/stream", { ...params, cursor: pushed.params.cursor }),
  );
  expect((await again())!.params.truncated).toBe(false);
  expect((await again())!.params.data.status).toBe("failure");
});

test("a stream is terminated when the subscriber loses access", async () => {
  const f = fixture();
  const next = messages(
    await f.call("events/stream", { name: runs, arguments: { repo }, cursor: null }),
  );
  await next();
  f.state.readers = [];
  setSystemTime(new Date(Date.now() + 61_000));
  const ended = (await next())!;
  expect(ended.method).toBe("notifications/events/terminated");
  expect(ended.params.error.code).toBe(-32024);
});

test("an expired token ends the stream without terminating the subscription", async () => {
  const f = fixture();
  const next = messages(
    await f.call("events/stream", { name: runs, arguments: { repo }, cursor: null }),
  );
  await next();
  f.state.failure = "invalid_token";
  setSystemTime(new Date(Date.now() + 61_000));
  const rest: (string | undefined)[] = [];
  for (let message = await next(); message; message = await next()) rest.push(message.method);
  expect(rest).not.toContain("notifications/events/terminated");
});

test("shutting down a listening server ends open streams", async () => {
  // The app checks the public host, which only exists once the port is bound.
  let app: ReturnType<typeof fixture>["app"] | undefined;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request) => app!(request) });
  cleanups.push(() => server.stop(true));
  const f = fixture({ publicUrl: server.url.origin });
  app = f.app;
  const response = await fetch(
    mcpRequest(
      `${server.url.origin}/mcp`,
      "events/stream",
      { name: runs, arguments: { repo }, cursor: null },
      "alice",
    ),
  );
  const next = messages(response);
  expect((await next())!.method).toBe("notifications/events/active");
  const stopped = server.stop();
  f.events.close();
  await stopped;
  while (await next());
});
