import { describe, expect, test } from "bun:test";
import { Effect, Schema } from "effect";
import {
  createCommandCatalog,
  execute,
  HostSession,
  type CapabilitySet,
  RepoViewClient,
  RepoViewInput,
  repoView,
  repoViewClientLayer,
} from "@wyattjoh/forgejo";

const outcome = {
  schema_version: 1 as const,
  request_id: null,
  command: "repo view",
  status: "success" as const,
  result: { repository: { full_name: "octo/hello" } },
  error: null,
  context: {},
  effects: [],
  diagnostics: [],
  next_steps: [],
};

describe("Effect repo view tracer", () => {
  test("uses the shared repo view outcome through a scoped Promise adapter", async () => {
    const calls: Array<[string, Record<string, unknown>]> = [];
    const client = RepoViewClient.of({
      invoke: async (command, input) => {
        calls.push([command, input]);
        return outcome;
      },
    });
    const result = await Effect.runPromise(
      repoView({ repo: "octo/hello" }).pipe(Effect.provide(repoViewClientLayer(client))),
    );
    expect(result).toEqual(outcome);
    expect(calls).toEqual([["repo view", { repo: "octo/hello" }]]);
  });

  test("accepts and rejects the same tracer inputs as the public catalog Zod schema", async () => {
    const definition = createCommandCatalog().find((entry) => entry.name === "repo view")!;
    for (const input of [{}, { repo: "octo/hello" }, { host: "https://forgejo.example" }]) {
      expect(definition.input.safeParse(input).success).toBe(true);
      expect(
        await Effect.runPromise(
          Schema.decodeUnknownEffect(RepoViewInput)(input, { onExcessProperty: "error" }),
        ),
      ).toEqual(input);
    }
    for (const input of [{ repo: "" }, { host: "" }, { unexpected: true }, { host: 42 }]) {
      expect(definition.input.safeParse(input).success).toBe(false);
      await expect(
        Effect.runPromise(
          Schema.decodeUnknownEffect(RepoViewInput)(input, { onExcessProperty: "error" }),
        ),
      ).rejects.toBeDefined();
    }
  });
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
