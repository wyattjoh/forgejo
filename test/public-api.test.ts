import { expect, test } from "bun:test";
import { createCommandCatalog, execute, HostSession, type CapabilitySet } from "@wyattjoh/forgejo";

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
