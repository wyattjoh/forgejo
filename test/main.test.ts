import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const projectRoot = new URL("..", import.meta.url).pathname;
// A command that waits on unused stdin never exits, so the budget only has to outlast a cold `bun
// run` start on a slow CI runner.
const stdinWaitBudgetMs = 2_000;

test("Human mode does not wait for unused standard input", async () => {
  const child = Bun.spawn(
    [
      "bun",
      "run",
      "packages/forgejo-cli/src/main.ts",
      "smoke",
      "echo",
      "--value",
      "test",
      "--dry-run",
    ],
    { cwd: projectRoot, stdin: "pipe", stdout: "pipe", stderr: "pipe" },
  );
  const exitCode = await Promise.race([
    child.exited,
    Bun.sleep(stdinWaitBudgetMs).then(() => undefined),
  ]);
  if (exitCode === undefined) child.kill();
  expect(exitCode).toBe(0);
});

test("the documented source invocation emits one Agent outcome without waiting for stdin", async () => {
  const child = Bun.spawn(
    [
      "bun",
      "run",
      "packages/forgejo-cli/src/main.ts",
      "smoke",
      "echo",
      "--agent",
      "--value",
      "test",
      "--dry-run",
    ],
    { cwd: projectRoot, stdin: "pipe", stdout: "pipe", stderr: "pipe" },
  );
  const exitCode = await Promise.race([
    child.exited,
    Bun.sleep(stdinWaitBudgetMs).then(() => undefined),
  ]);
  if (exitCode === undefined) child.kill();
  expect(exitCode).toBe(0);
  const stdout = await new Response(child.stdout).text();
  const stderr = await new Response(child.stderr).text();
  expect(stderr).toBe("");
  expect(stdout.split("\n").filter(Boolean)).toHaveLength(1);
  expect(JSON.parse(stdout)).toMatchObject({
    command: "smoke echo",
    status: "success",
    request_id: null,
  });
});

test("the real executable accepts repo view in Human, Agent, and strict Request modes", async () => {
  const configDirectory = await mkdtemp(join(tmpdir(), "forgejo-main-"));
  try {
    await writeFile(
      join(configDirectory, "config.json"),
      JSON.stringify({ schema_version: 1, hosts: [] }),
    );
    const run = async (
      args: string[],
      request = "",
      effectOptIn = false,
      preload?: string,
      forgejoHost = "http://127.0.0.1:1",
    ) => {
      const child = Bun.spawn(
        [
          "bun",
          ...(preload ? ["--preload", preload] : []),
          "run",
          "packages/forgejo-cli/src/main.ts",
          ...args,
        ],
        {
          cwd: projectRoot,
          stdin: request ? new Blob([request]) : "ignore",
          stdout: "pipe",
          stderr: "pipe",
          env: {
            ...process.env,
            FORGEJO_CONFIG_DIR: configDirectory,
            FORGEJO_HOST: forgejoHost,
            ...(effectOptIn ? { FORGEJO_EFFECT_REPO_VIEW: "1" } : {}),
          },
        },
      );
      const exitCode = await Promise.race([
        child.exited,
        Bun.sleep(stdinWaitBudgetMs).then(() => undefined),
      ]);
      if (exitCode === undefined) child.kill();
      return {
        exitCode,
        stdout: await new Response(child.stdout).text(),
        stderr: await new Response(child.stderr).text(),
      };
    };

    const human = await run(["repo", "view", "octo/hello"]);
    const agent = await run(["repo", "view", "octo/hello", "--agent"]);
    const request = await run(
      ["repo", "view", "--input-output", "json"],
      JSON.stringify({
        schema_version: 1,
        request_id: "cli-boundary",
        input: { repo: "octo/hello" },
      }),
    );
    const strictArgv = await run(["repo", "view", "octo/hello", "--input-output", "json"]);
    const effectAgent = await run(["repo", "view", "octo/hello", "--agent"], "", true);
    const effectRequest = await run(
      ["repo", "view", "--input-output", "json"],
      JSON.stringify({
        schema_version: 1,
        request_id: "cli-boundary",
        input: { repo: "octo/hello" },
      }),
      true,
    );

    expect(human.exitCode).toBe(1);
    expect(human.stdout + human.stderr).toContain("host.not_found");
    expect(agent.exitCode).toBe(1);
    expect(agent.stderr).toBe("");
    expect(agent.stdout.split("\n").filter(Boolean)).toHaveLength(1);
    expect(JSON.parse(agent.stdout)).toMatchObject({
      command: "repo view",
      status: "error",
      error: { code: "host.required" },
    });
    expect(request.exitCode).toBe(1);
    expect(request.stderr).toBe("");
    expect(request.stdout.split("\n").filter(Boolean)).toHaveLength(1);
    expect(JSON.parse(request.stdout)).toMatchObject({
      request_id: "cli-boundary",
      command: "repo view",
      status: "error",
      error: { code: "host.required" },
    });
    expect(effectAgent.exitCode).toBe(agent.exitCode);
    expect(JSON.parse(effectAgent.stdout)).toEqual(JSON.parse(agent.stdout));
    expect(effectRequest.exitCode).toBe(request.exitCode);
    expect(JSON.parse(effectRequest.stdout)).toEqual(JSON.parse(request.stdout));
    expect(strictArgv.exitCode).toBe(2);
    expect(JSON.parse(strictArgv.stdout)).toMatchObject({
      command: "repo view",
      status: "error",
      error: { code: "argv.invalid" },
    });
  } finally {
    await rm(configDirectory, { recursive: true, force: true });
  }
});

test("the executable opt-in preserves repo view output against a loopback Forgejo upstream", async () => {
  const root = await mkdtemp(join(tmpdir(), "forgejo-effect-main-"));
  const server = Bun.serve({
    port: 0,
    fetch(request) {
      if (new URL(request.url).pathname !== "/api/v1/repos/octo/hello")
        return new Response("not found", { status: 404 });
      return Response.json({
        name: "hello",
        owner: { login: "octo" },
        description: "Loopback repository",
        private: false,
        archived: false,
        fork: false,
        default_branch: "main",
        clone_url: "https://forgejo.test/octo/hello.git",
        html_url: "https://forgejo.test/octo/hello",
      });
    },
  });
  try {
    const host = `http://127.0.0.1:${server.port}`;
    await writeFile(
      join(root, "config.json"),
      JSON.stringify({
        schema_version: 1,
        hosts: [
          {
            url: host,
            identity: { id: "1", login: "tester" },
            server_version: null,
            swagger_sha256: null,
          },
        ],
      }),
    );
    const preload = join(root, "secrets.ts");
    await writeFile(
      preload,
      'Bun.secrets = { get: async () => "loopback-token", set: async () => {}, delete: async () => true };',
    );
    const run = async (enabled: boolean) => {
      const child = Bun.spawn(
        [
          "bun",
          "--preload",
          preload,
          "packages/forgejo-cli/src/main.ts",
          "repo",
          "view",
          "octo/hello",
        ],
        {
          cwd: projectRoot,
          stdin: "ignore",
          stdout: "pipe",
          stderr: "pipe",
          env: {
            ...process.env,
            FORGEJO_CONFIG_DIR: root,
            FORGEJO_HOST: host,
            ...(enabled ? { FORGEJO_EFFECT_REPO_VIEW: "1" } : {}),
          },
        },
      );
      return {
        exitCode: await child.exited,
        stdout: await new Response(child.stdout).text(),
        stderr: await new Response(child.stderr).text(),
      };
    };

    const normal = await run(false);
    const optedIn = await run(true);
    expect(normal.stderr).toBe("");
    expect(normal.exitCode).toBe(0);
    expect(optedIn.exitCode).toBe(normal.exitCode);
    expect(optedIn.stdout).toBe(normal.stdout);
    expect(optedIn.stderr).toBe(normal.stderr);
    expect(normal.stdout).toContain("Loopback repository");
  } finally {
    server.stop(true);
    await rm(root, { recursive: true, force: true });
  }
});
