import { expect, test } from "bun:test";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CommandOutcome } from "../packages/forgejo/src/runtime";

const executable = fileURLToPath(new URL("../packages/forgejo-cli/src/main.ts", import.meta.url));
const repository = "alice/demo";
const repositoryPath = `/api/v1/repos/${repository}`;
const authorization = "token loopback-token";

type WireRequest = {
  method: string;
  path: string;
  authorization: string | null;
  body: unknown;
};

type CliResult = { exit: number; stdout: string; stderr: string };
type CliFixture = {
  host: string;
  sends: WireRequest[];
  directory: string;
  run: (args: string[], stdin?: string, environment?: Record<string, string>) => Promise<CliResult>;
};

async function withCli(reply: Response | null, check: (fixture: CliFixture) => Promise<void>) {
  const answer = await reply?.text();
  const directory = await mkdtemp(join(tmpdir(), "forgejo-mutations-cli-"));
  const sends: WireRequest[] = [];
  const server = createServer((request, response) => {
    let raw = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => (raw += chunk));
    request.on("end", () => {
      let body: unknown;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = raw;
      }
      sends.push({
        method: request.method ?? "",
        path: request.url ?? "",
        authorization: request.headers.authorization ?? null,
        body,
      });
      if (!reply) {
        // Close only this socket before response headers; keep listening to catch any replay.
        request.socket.destroy();
        return;
      }
      response.writeHead(reply.status, Object.fromEntries(reply.headers));
      response.end(answer);
    });
  });
  try {
    await once(server.listen(0, "127.0.0.1"), "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected loopback address");
    const host = `http://127.0.0.1:${address.port}`;
    const preload = join(directory, "secrets.ts");
    await Promise.all([
      writeFile(
        join(directory, "config.json"),
        JSON.stringify({
          schema_version: 1,
          hosts: [
            {
              url: host,
              identity: { id: "1", login: "alice" },
              server_version: null,
              swagger_sha256: null,
            },
          ],
        }),
      ),
      writeFile(
        preload,
        `Bun.secrets = { get: async () => "loopback-token" };
const fetchLoopback = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin !== ${JSON.stringify(host)}) throw new Error("Unexpected test upstream");
  return fetchLoopback(input, init);
};`,
      ),
    ]);
    await check({
      host,
      sends,
      directory,
      async run(args, stdin, environment) {
        const child = Bun.spawn([process.execPath, "--preload", preload, executable, ...args], {
          cwd: directory,
          stdin: stdin === undefined ? "ignore" : new Blob([stdin]),
          stdout: "pipe",
          stderr: "pipe",
          env: {
            ...process.env,
            FORGEJO_CONFIG_DIR: directory,
            FORGEJO_CACHE_DIR: directory,
            FORGEJO_HOST: host,
            NO_PROXY: "127.0.0.1",
            no_proxy: "127.0.0.1",
            ...environment,
          },
          timeout: 3000,
        });
        const [exit, stdout, stderr] = await Promise.all([
          child.exited,
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
        ]);
        return { exit, stdout, stderr };
      },
    });
  } finally {
    const closed = new Promise<void>((resolve) => server.close(() => resolve()));
    server.closeAllConnections();
    await closed;
    await rm(directory, { recursive: true, force: true });
  }
}

function outcome(result: CliResult, exit: number): CommandOutcome {
  expect(result.stderr).toBe("");
  expect(result.exit).toBe(exit);
  return JSON.parse(result.stdout);
}

function approval(result: CliResult, action: string): string {
  const denied = outcome(result, 1);
  expect(denied).toMatchObject({
    status: "error",
    error: { code: "approval.required" },
    effects: [{ action, state: "planned" }],
  });
  const approve = denied.next_steps.find((step) => step.action === "approve");
  if (!approve) throw new Error("Expected an approval grant");
  return approve.grant;
}

test("Human repo edit keeps planning, approval, and leaf-local flags with the Effect parser", async () => {
  await withCli(
    Response.json({ name: "demo", owner: { login: "alice" }, description: "Local fixture" }),
    async ({ host, sends, run }) => {
      const args = ["repo", "edit", repository, "--host", host, "--description=Local fixture"];
      const refused = await run(args);
      expect(refused.exit).toBe(1);
      expect(refused.stderr).toContain("approval.required");
      const grant = approval(await run([...args, "--agent"]), "repository.edit");

      const preview = await run([...args, "--approve", grant, "--dry-run"]);
      expect(preview.exit).toBe(0);
      expect(preview.stderr).toBe("");
      expect(preview.stdout).toContain("planned");

      const invalid = await run([...args, "--approve", grant, "--archived"]);
      expect(invalid.exit).toBe(2);
      expect(invalid.stderr).toContain("--archived");
      expect(sends).toEqual([]);

      const edited = await run([...args, "--approve", grant]);
      expect(edited.exit).toBe(0);
      expect(edited.stderr).toBe("");
      expect(edited.stdout).toContain("succeeded");
      expect(sends).toEqual([
        {
          method: "PATCH",
          path: repositoryPath,
          authorization,
          body: { description: "Local fixture" },
        },
      ]);
    },
  );
}, 15_000);

test("the executable does not suggest replay after Git push is interrupted", async () => {
  await withCli(
    Response.json(
      {
        name: "demo",
        owner: { login: "alice" },
        clone_url: "https://example.invalid/alice/demo.git",
      },
      { status: 201 },
    ),
    async ({ host, directory, run, sends }) => {
      const attempts = join(directory, "push-attempts");
      await writeFile(
        join(directory, "git"),
        `#!/bin/sh
case "$1" in
  remote) exit 0 ;;
  push) printf 'push\\n' >> "$TEST_PUSH_ATTEMPTS"; kill -TERM $$ ;;
  *) exit 99 ;;
esac
`,
        { mode: 0o700 },
      );
      const environment = {
        PATH: `${directory}:${process.env.PATH}`,
        TEST_PUSH_ATTEMPTS: attempts,
      };
      const args = [
        "repo",
        "create",
        "demo",
        "--host",
        host,
        "--source",
        directory,
        "--push",
        "--agent",
      ];
      const refused = outcome(await run(args, undefined, environment), 1);
      expect(refused.error?.code).toBe("approval.required");
      expect(sends).toEqual([]);
      const step = refused.next_steps.find((value) => value.action === "approve");
      if (!step) throw new Error("Expected an approval grant");
      const interrupted = outcome(
        await run([...args, "--approve", step.grant], undefined, environment),
        1,
      );
      expect(interrupted).toMatchObject({
        result: { full_name: "alice/demo" },
        error: { code: "git.push_unknown" },
        effects: [
          { effect_id: "repository.create", state: "succeeded" },
          { effect_id: "git.remote.add", state: "succeeded" },
          { effect_id: "git.push", state: "unknown", details: { transmitted: true } },
        ],
        next_steps: [],
      });
      expect(sends.map(({ method, path }) => [method, path])).toEqual([
        ["POST", "/api/v1/user/repos"],
      ]);
      expect(await readFile(attempts, "utf8")).toBe("push\n");
    },
  );
}, 15_000);

test("Human pr review accepts the original grant-then-verdict order, not the reverse", async () => {
  await withCli(Response.json({ id: 11 }, { status: 201 }), async ({ host, sends, run }) => {
    const args = ["pr", "review", "7", "--repo", repository, "--host", host, "--approve"];
    const refused = await run(args);
    expect(refused.exit).toBe(1);
    expect(refused.stderr).toContain("approval.required");
    const grant = approval(await run([...args, "--agent"]), "pull_request.review");
    expect(sends).toEqual([]);

    const rejected = await run([...args, "--approve", grant]);
    expect(rejected.exit).toBe(2);
    expect(rejected.stdout).toBe("");
    expect(rejected.stderr).toContain("request.invalid");
    expect(sends).toEqual([]);

    const reviewed = await run([...args.slice(0, -1), "--approve", grant, "--approve"]);
    expect(reviewed.exit).toBe(0);
    expect(reviewed.stderr).toBe("");
    expect(reviewed.stdout).toContain("succeeded");
    expect(sends).toEqual([
      {
        method: "POST",
        path: `${repositoryPath}/pulls/7/reviews`,
        authorization,
        body: { event: "APPROVED" },
      },
    ]);
  });
}, 15_000);

test("Agent pr review distinguishes the review action from the write grant", async () => {
  await withCli(Response.json({ id: 11 }, { status: 201 }), async ({ host, sends, run }) => {
    const args = ["pr", "review", "7", "--repo", repository, "--host", host, "--agent"];
    const preview = outcome(await run([...args, "--approve", "--dry-run"]), 0);
    expect(preview).toMatchObject({
      command: "pr review",
      request_id: null,
      status: "success",
      effects: [{ action: "pull_request.review", state: "planned" }],
      next_steps: [],
    });
    const grant = approval(
      await run([...args, "--approve", "invalid", "--approve"]),
      "pull_request.review",
    );
    const approved = [...args, "--approve", grant, "--approve"];
    expect(outcome(await run([...approved, "--request-changes"]), 2)).toMatchObject({
      error: { code: "request.invalid" },
      effects: [],
    });
    expect(sends).toEqual([]);

    expect(outcome(await run(approved), 0)).toMatchObject({
      command: "pr review",
      status: "success",
      effects: [{ action: "pull_request.review", state: "succeeded" }],
    });
    expect(sends).toEqual([
      {
        method: "POST",
        path: `${repositoryPath}/pulls/7/reviews`,
        authorization,
        body: { event: "APPROVED" },
      },
    ]);
  });
}, 15_000);

test.each([
  ["workflow run", 403, "auth.required", "failed"],
  ["workflow run", 502, "actions.request_failed", "unknown"],
  ["issue create", 403, "auth.required", "failed"],
  ["issue create", 502, "issue.request_failed", "unknown"],
] as const)(
  "Request %s classifies HTTP %i without sending twice",
  async (command, status, code, state) => {
    await withCli(Response.json({}, { status }), async ({ host, sends, run }) => {
      const isWorkflow = command === "workflow run";
      const action = isWorkflow ? "workflow.dispatch" : "issue.create";
      const args = [...command.split(" "), "--input-output", "json"];
      const body = JSON.stringify({
        schema_version: 1,
        request_id: "status",
        input: {
          host,
          repo: repository,
          ...(isWorkflow ? { workflow: "ci.yml", ref: "main" } : { title: "Fixture" }),
        },
      });
      const grant = approval(await run(args, body), action);
      approval(await run([...args, "--approve", "invalid"], body), action);
      expect(sends).toEqual([]);
      const result = outcome(await run([...args, "--approve", grant], body), 1);
      expect(result).toMatchObject({
        error: { code },
        effects: [{ action, state }],
        next_steps: [],
      });
      expect(result.effects[0]?.details.transmitted).toBe(state === "unknown" ? true : undefined);
      expect(sends.map(({ method, path }) => [method, path])).toEqual([
        [
          "POST",
          isWorkflow
            ? `${repositoryPath}/actions/workflows/ci.yml/dispatches`
            : `${repositoryPath}/issues`,
        ],
      ]);
    });
  },
  15_000,
);

test("Request issue comment refuses stray inputs and reports a lost answer without replaying the POST", async () => {
  await withCli(null, async ({ host, sends, run }) => {
    const args = ["issue", "comment", "--input-output", "json"];
    const request_id = "comment-1";
    const request = {
      schema_version: 1,
      request_id,
      input: { host, repo: repository, index: 7, body: "Once only" },
    };
    const body = JSON.stringify(request);
    expect(outcome(await run([...args, "--dry-run"], body), 0)).toMatchObject({
      request_id,
      status: "success",
      effects: [{ action: "issue.comment.create", state: "planned" }],
      next_steps: [],
    });
    const grant = approval(await run(args, body), "issue.comment.create");
    const approved = [...args, "--approve", grant];
    expect(outcome(await run([...approved, "--body", "Override"], body), 2)).toMatchObject({
      request_id,
      error: { code: "argv.invalid" },
      effects: [],
    });
    const extraKey = JSON.stringify({ ...request, input: { ...request.input, force: true } });
    expect(outcome(await run(approved, extraKey), 2)).toMatchObject({
      request_id,
      error: { code: "request.invalid" },
      effects: [],
    });
    expect(sends).toEqual([]);

    const interrupted = outcome(await run(approved, body), 1);
    expect(sends).toEqual([
      {
        method: "POST",
        path: `${repositoryPath}/issues/7/comments`,
        authorization,
        body: { body: "Once only" },
      },
    ]);
    expect(interrupted).toMatchObject({
      command: "issue comment",
      request_id,
      status: "error",
      error: { code: "issue.network" },
      effects: [
        { action: "issue.comment.create", state: "unknown", details: { transmitted: true } },
      ],
      next_steps: [],
    });
  });
}, 15_000);
