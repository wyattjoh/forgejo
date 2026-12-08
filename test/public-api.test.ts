import { expect, test } from "bun:test";
import {
  createCommandCatalog,
  createIssuesGateway,
  createPullRequestsGateway,
  execute,
  HostSession,
  type CapabilitySet,
} from "@wyattjoh/forgejo";

test("public gateway writes reject malformed path encoding without starting a request", async () => {
  let sends = 0;
  const fetchAdapter = async () => {
    sends++;
    throw new Error("unexpected request");
  };
  const issue = createIssuesGateway(fetchAdapter);
  const pull = createPullRequestsGateway(fetchAdapter);
  const host = "https://forgejo.example";
  const owner = "\ud800";
  const input = {
    title: "title",
    body: undefined,
    assignees: undefined,
    milestone: "a named milestone",
  };
  const issueInput = { ...input, dueDate: undefined, state: undefined };
  const pullInput = { ...input, base: "main", head: "branch" };
  for (const write of [
    () => issue.create(host, "token", owner, "repo", issueInput),
    () => issue.edit(host, "token", owner, "repo", 7, issueInput),
    () => pull.create(host, "token", owner, "repo", pullInput),
    () => pull.edit(host, "token", owner, "repo", 7, pullInput),
  ]) {
    const result = write();
    expect(result).toBeInstanceOf(Promise);
    await expect(result).rejects.toBeInstanceOf(URIError);
  }
  expect(sends).toBe(0);
});

test("the public catalog still validates repo view selectors with Zod", () => {
  const definition = createCommandCatalog().find((leaf) => leaf.name === "repo view")!;
  for (const input of [{}, { repo: "octo/hello" }, { host: "https://forgejo.example" }])
    expect(definition.input.parse(input)).toEqual(input);
  for (const input of [
    { repo: "" },
    { repo: "hello" },
    { host: "" },
    { unexpected: true },
    { host: 42 },
  ])
    expect(definition.input.safeParse(input).success).toBe(false);
});

test("public Zod inputs still decode defaults for the shared read executor and reject extra fields", async () => {
  const catalog = createCommandCatalog();
  const definition = catalog.find((leaf) => leaf.name === "issue list")!;
  const input = { host: "https://forgejo.example", repo: "octo/demo" };
  expect(definition.input.parse(input)).toEqual({
    ...input,
    assignee: [],
    label: [],
    limit: 30,
    page: 1,
    state: "open",
  });
  for (const invalid of [{ page: "1" }, { label: "one" }, { repo: "demo" }, { unexpected: true }]) {
    const raw = { ...input, ...invalid };
    const rejected = definition.input.safeParse(raw);
    expect(rejected.success).toBe(false);
    if (rejected.success) throw new Error("expected Zod rejection");
    const outcome = await execute(
      {
        command: definition.name,
        input: raw,
        requestId: "invalid-read",
        mode: "request",
        approval: undefined,
        dryRun: false,
      },
      catalog,
      undefined as never,
    );
    expect(outcome.status).toBe("error");
    expect(outcome.error?.code).toBe("request.invalid");
    expect(JSON.parse(JSON.stringify(outcome.error?.details.issues))).toEqual(
      rejected.error.issues,
    );
  }
});

test("catalog decoding preserves issue changes, verdicts, normalization and approval digests", async () => {
  const catalog = createCommandCatalog();
  const invoke = (command: string, input: Record<string, unknown>) =>
    execute(
      { command, input, requestId: null, mode: "request", approval: undefined, dryRun: true },
      catalog,
      { cancelled: () => false } as CapabilitySet,
    );
  const invalid = await invoke("issue edit", { repo: "octo/demo", index: 7 });
  expect(invalid.error).toMatchObject({
    code: "request.invalid",
    details: { issues: [{ code: "custom", path: [], message: "Expected an issue change" }] },
  });
  const review = await invoke("pr review", { index: 7, approve: true, comment: true });
  expect(review.error).toMatchObject({
    code: "request.invalid",
    details: {
      issues: [{ code: "custom", path: [], message: "Choose exactly one review action" }],
    },
  });

  for (const [command, input] of [
    ["issue edit", { repo: "octo/demo", index: 7, body: undefined }],
    ["issue edit", { repo: "octo/demo", index: 7, label: [] }],
    ["pr review", { index: 7, approve: false, request_changes: true }],
    ["repo edit", { website: "  https://exa\\nmple.com  ", repo: "octo/demo" }],
    ["api", { endpoint: "/version", method: "pOsT", input: new Uint8Array([0, 10]) }],
    ["run cancel", { run: { value: 7, kind: "number" }, repo: "octo/demo" }],
  ] as const) {
    const leaf = catalog.find((definition) => definition.name === command)!;
    const parsed = leaf.input.parse(input);
    const { preflight: _, ...preflightFree } = leaf;
    const request = {
      command,
      input,
      requestId: null,
      mode: "request",
      approval: undefined,
      dryRun: true,
    } as const;
    const capabilities = { cancelled: () => false } as CapabilitySet;
    const [native, facade] = await Promise.all([
      execute(request, [preflightFree], capabilities),
      execute(
        { ...request, input: parsed },
        [{ ...preflightFree, input: leaf.input.clone() }],
        capabilities,
      ),
    ]);
    expect(native.status).toBe("success");
    expect(typeof native.context.plan_digest).toBe("string");
    expect(native).toEqual(facade);
  }
});

test("execute uses a caller's replacement for the public Promise handler of a built-in read", async () => {
  const catalog = createCommandCatalog();
  const definition = catalog.find((leaf) => leaf.name === "issue list")!;
  definition.handler = async (input) => ({ result: { label: input.label, page: input.page } });
  const capabilities: CapabilitySet = {
    host: undefined,
    git: undefined,
    repositories: undefined,
    cwd: "",
    environment: {},
    gateway: { smoke: async ({ value }) => ({ echoed: value }) },
    clock: { now: () => new Date(0) },
    cancelled: () => false,
  };
  const outcome = await execute(
    {
      command: definition.name,
      input: {},
      requestId: null,
      mode: "request",
      approval: undefined,
      dryRun: false,
    },
    catalog,
    capabilities,
  );
  expect(outcome.status).toBe("success");
  expect(outcome.result).toEqual({ label: [], page: 1 });
});

test("public HostSession reads preserve Promise failures and read status never serializes credentials", async () => {
  const host = "https://forgejo.example";
  const profile = {
    url: host,
    identity: { id: "1", login: "octo" },
    server_version: null,
    swagger_sha256: null,
  };
  const refusal = new Error("auth.keychain_unavailable");
  let refuse = true;
  const session = new HostSession(
    { load: async () => ({ schema_version: 1, hosts: [profile] }), save: async () => {} },
    {
      get: async (_service, _host, noUi) => {
        expect(noUi).toBe(true);
        if (refuse) throw refusal;
        return "private-credential";
      },
      put: async () => {},
      remove: async () => {},
    },
    {
      inspect: async () => ({
        version: "1.0.0",
        identity: profile.identity,
        swagger: '{"paths":{}}',
      }),
    },
    [],
    () => new Date(0),
  );
  await expect(session.authenticated("forgejo.example", true)).rejects.toBe(refusal);
  await expect(session.status("forgejo.example", true)).rejects.toBe(refusal);
  const catalog = createCommandCatalog();
  const capabilities: CapabilitySet = {
    host: session,
    git: undefined,
    repositories: undefined,
    cwd: "",
    environment: {},
    gateway: { smoke: async ({ value }) => ({ echoed: value }) },
    clock: { now: () => new Date(0) },
    cancelled: () => false,
  };
  const invoke = () =>
    execute(
      {
        command: "auth status",
        input: { host },
        requestId: "status",
        mode: "request",
        approval: undefined,
        dryRun: false,
      },
      catalog,
      capabilities,
    );
  expect((await invoke()).error?.code).toBe("auth.keychain_unavailable");
  refuse = false;
  const outcome = await invoke();
  expect(outcome.status).toBe("success");
  expect(outcome.result).toMatchObject({
    status: {
      url: host,
      identity: profile.identity,
      credential_present: true,
      server_version: "1.0.0",
    },
  });
  expect(JSON.stringify(outcome)).not.toContain("private-credential");
});
