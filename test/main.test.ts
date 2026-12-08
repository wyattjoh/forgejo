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
      effectOptIn: boolean | "reads" = false,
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
            FORGEJO_EFFECT_REPO_VIEW: effectOptIn === true ? "1" : "0",
            FORGEJO_EFFECT_READS: effectOptIn === "reads" ? "1" : "0",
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
    const effectHelp = await run(["issue", "list", "-h"], "", "reads");
    expect(effectHelp.exitCode).toBe(0);
    expect(effectHelp.stderr).toBe("");
    expect(effectHelp.stdout).toContain("GLOBAL FLAGS");
    expect(effectHelp.stdout).toContain("--label");
    const version = await run(["-V"]);
    for (const argv of [
      ["-V"],
      ["repo", "view", "--help", "--version"],
      ["issue", "list", "--label", "-V"],
      ["issue", "list", "--label", "--version"],
      ["repo", "help", "list", "--version"],
      ["repo", "list", "--version", "-V"],
    ])
      expect(await run(argv, "", "reads")).toEqual(version);
    const repeatedHelp = await run(["repo", "list", "--help", "-h"], "", "reads");
    expect(repeatedHelp.exitCode).toBe(0);
    expect(repeatedHelp.stderr).toBe("");
    expect(repeatedHelp.stdout).toContain("List repositories for an owner");
    const unexpectedOperand = await run(["issue", "list", "--all", "false"], "", "reads");
    expect(unexpectedOperand.exitCode).toBe(2);
    expect(unexpectedOperand.stdout).toBe("");
    expect(unexpectedOperand.stderr).toContain("false");
    for (const flag of ["--no-help", "--dry-run=false", "-hV", "-xV"]) {
      const rejected = await run(["repo", "view", flag], "", "reads");
      expect(rejected.exitCode).toBe(2);
      expect(rejected.stdout).toBe("");
      expect(rejected.stderr).toContain(flag);
    }
    for (const argv of [
      // Bun consumes the first leading `--`; the second reaches Forgejo.
      ["--", "--", "repo", "view", "octo/hello"],
      ["--", "--", "repo", "list", "--version"],
      ["repo", "--", "view", "octo/hello"],
      ["repo", "view", "--host", "--help"],
      ["repo", "view", "--host", "--"],
      ["issue", "list", "--label", "-h"],
      ["repo", "view", "--dry-run", "--dry-run"],
      ["pr", "review", "7", "--approve", "--approve", "grant", "--dry-run"],
    ]) {
      expect(await run(argv, "", "reads")).toEqual(await run(argv));
    }
    const rootOperands = await run(["--", "--", "issue", "list", "--label", "x"], "", "reads");
    expect(rootOperands.exitCode).toBe(2);
    expect(rootOperands.stdout).toBe("");
    expect(rootOperands.stderr).toContain("--label");
    const body = JSON.stringify({ schema_version: 1, request_id: "refused", input: {} });
    for (const [argv, stdin, code, requestId] of [
      [["issue", "--agent"], "", "argv.invalid", null],
      [["issue", "list", "--agent", "--help"], "", "argv.invalid", null],
      [["issue", "list", "--agent", "--unknown"], "", "argv.invalid", null],
      [
        ["issue", "list", "--input-output", "json", "--limit", "1"],
        body,
        "argv.invalid",
        "refused",
      ],
      [
        ["issue", "list", "--input-output", "json"],
        body.replace('"input":{}', '"input":{"bogus":1}'),
        "request.invalid",
        "refused",
      ],
    ] as const) {
      const refused = await run([...argv], stdin, "reads");
      expect(refused).toEqual(await run([...argv], stdin));
      expect(refused.exitCode).toBe(2);
      expect(refused.stderr).toBe("");
      expect(refused.stdout.trimEnd().split("\n")).toHaveLength(1);
      expect(JSON.parse(refused.stdout)).toMatchObject({
        schema_version: 1,
        status: "error",
        request_id: requestId,
        error: { code },
        result: null,
      });
    }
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
}, 12_000);

test("the executable read routes materialize options against one loopback Forgejo upstream", async () => {
  const root = await mkdtemp(join(tmpdir(), "forgejo-effect-main-"));
  const issueQueries: URLSearchParams[] = [];
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/api/v1/users/false/repos") return Response.json([]);
      if (url.pathname === "/api/v1/repos/octo/hello/issues") {
        if (request.headers.get("authorization") !== "token loopback-token")
          return new Response("missing credential", { status: 401 });
        issueQueries.push(url.searchParams);
        return Response.json([]);
      }
      if (url.pathname !== "/api/v1/repos/octo/hello")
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
      'Object.defineProperty(Bun, "secrets", { value: { get: async () => "loopback-token" } });',
    );
    const run = async (args: string[], mode: "legacy" | "tracer" | "reads", stdin = "") => {
      const child = Bun.spawn(
        ["bun", "--preload", preload, "packages/forgejo-cli/src/main.ts", ...args],
        {
          cwd: projectRoot,
          signal: AbortSignal.timeout(stdinWaitBudgetMs),
          stdin: stdin ? new Blob([stdin]) : "ignore",
          stdout: "pipe",
          stderr: "pipe",
          env: {
            ...process.env,
            FORGEJO_CONFIG_DIR: root,
            FORGEJO_HOST: host,
            FORGEJO_EFFECT_REPO_VIEW: mode === "tracer" ? "1" : "0",
            FORGEJO_EFFECT_READS: mode === "reads" ? "1" : "0",
          },
        },
      );
      return {
        exitCode: await child.exited,
        stdout: await new Response(child.stdout).text(),
        stderr: await new Response(child.stderr).text(),
      };
    };

    const view = ["repo", "view", "octo/hello"];
    const normal = await run(view, "legacy");
    expect(normal.stderr).toBe("");
    expect(normal.exitCode).toBe(0);
    expect(await run(view, "tracer")).toEqual(normal);
    expect(await run(view, "reads")).toEqual(normal);
    expect(normal.stdout).toContain("Loopback repository");
    const booleanLikeOwner = ["repo", "list", "--dry-run", "false"];
    const legacyList = await run(booleanLikeOwner, "legacy");
    expect(legacyList.exitCode).toBe(0);
    expect(await run(booleanLikeOwner, "reads")).toEqual(legacyList);

    const flags = [
      "--host",
      host,
      "--repo=octo/hello",
      "--label",
      "a",
      "--label=b",
      "--assignee",
      "test",
      "--page",
      "1",
      "--page=0x2",
      "--limit",
      "10",
      "--search",
      "-h",
    ];
    const list = ["issue", "list", ...flags];
    const human = await run(list, "legacy");
    expect(human.exitCode).toBe(0);
    expect(human.stderr).toBe("");
    expect(await run(list, "reads")).toEqual(human);
    const agent = await run([...list.slice(0, -2), "--search=-h", "--agent"], "reads");
    const request = await run(
      ["issue", "list", "--input-output", "json"],
      "reads",
      JSON.stringify({
        schema_version: 1,
        request_id: "list-loopback",
        input: {
          host,
          repo: "octo/hello",
          label: ["a", "b"],
          assignee: ["test"],
          page: 2,
          limit: 10,
          search: "-h",
        },
      }),
    );
    expect(request.exitCode).toBe(0);
    expect(agent.exitCode).toBe(0);
    expect(agent.stderr).toBe("");
    expect(request.stderr).toBe("");
    expect(agent.stdout.trimEnd().split("\n")).toHaveLength(1);
    expect(request.stdout.trimEnd().split("\n")).toHaveLength(1);
    expect(JSON.parse(request.stdout)).toEqual({
      ...JSON.parse(agent.stdout),
      request_id: "list-loopback",
    });
    expect(JSON.parse(request.stdout)).toMatchObject({
      schema_version: 1,
      command: "issue list",
      status: "success",
      result: { items: [], truncated: false },
      effects: [],
    });
    expect(issueQueries.map((query) => Object.fromEntries(query))).toEqual(
      Array.from({ length: 4 }, () => ({
        state: "open",
        page: "2",
        limit: "10",
        labels: "a,b",
        assigned_by: "test",
        q: "-h",
      })),
    );
  } finally {
    server.stop(true);
    await rm(root, { recursive: true, force: true });
  }
});
