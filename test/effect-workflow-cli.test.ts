import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CommandOutcome } from "../packages/forgejo/src/runtime";

const root = new URL("..", import.meta.url).pathname;

test("workflow dispatch preserves approval, planning, success and exit mapping in the executable", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forgejo-workflow-cli-"));
  const sends: unknown[] = [];
  let dropConnection = false;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request, upstream) {
      if (
        new URL(request.url).pathname !==
        "/api/v1/repos/alice/demo/actions/workflows/ci.yml/dispatches"
      )
        return new Response(null, { status: 404 });
      expect(request.method).toBe("POST");
      sends.push(await request.json());
      if (dropConnection) await upstream.stop(true);
      return Response.json({ id: 7, run_number: 3 }, { status: 201 });
    },
  });
  try {
    const host = `http://127.0.0.1:${server.port}`;
    await writeFile(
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
    );
    const preload = join(directory, "secrets.ts");
    await writeFile(
      preload,
      'Bun.secrets = { get: async () => "loopback-token", set: async () => {}, delete: async () => true };',
    );
    const flags = [
      "ci.yml",
      "--repo",
      "alice/demo",
      "--host",
      host,
      "--ref",
      "main",
      "--field",
      "key=001",
    ];
    const body = JSON.stringify({
      schema_version: 1,
      request_id: "dispatch-1",
      input: {
        repo: "alice/demo",
        host,
        workflow: "ci.yml",
        ref: "main",
        field: ["key=001"],
      },
    });
    const run = async (
      mode: "human" | "agent" | "request",
      enabled: boolean,
      extra: string[] = [],
    ) => {
      const args =
        mode === "request"
          ? ["--input-output", "json"]
          : [...flags, ...(mode === "agent" ? ["--agent"] : [])];
      const child = Bun.spawn(
        [
          "bun",
          "--preload",
          preload,
          "packages/forgejo-cli/src/main.ts",
          "workflow",
          "run",
          ...args,
          ...extra,
        ],
        {
          cwd: root,
          stdin: mode === "request" ? new Blob([body]) : "ignore",
          stdout: "pipe",
          stderr: "pipe",
          env: {
            ...process.env,
            FORGEJO_CONFIG_DIR: directory,
            FORGEJO_HOST: host,
            FORGEJO_EFFECT_WORKFLOW_DISPATCH: enabled ? "1" : "0",
          },
          timeout: 3000,
        },
      );
      const [exit, stdout, stderr] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ]);
      return { exit, stdout, stderr };
    };
    let grant = "";
    for (const mode of ["human", "agent", "request"] as const) {
      const preview = await run(mode, true, ["--dry-run"]);
      expect(preview).toEqual(await run(mode, false, ["--dry-run"]));
      expect(preview.exit).toBe(0);
      expect(preview.stderr).toBe("");
      expect(preview.stdout).toContain("planned");
      const denied = await run(mode, true);
      expect(denied).toEqual(await run(mode, false));
      expect(await run(mode, true, ["--approve", "invalid"])).toEqual(denied);
      expect(denied.exit).toBe(1);
      if (mode === "human") {
        expect(denied.stderr).toContain("approval.required");
        continue;
      }
      expect(denied.stderr).toBe("");
      const planned: CommandOutcome = JSON.parse(denied.stdout);
      expect(planned).toMatchObject({
        command: "workflow run",
        request_id: mode === "request" ? "dispatch-1" : null,
        error: { code: "approval.required" },
        effects: [{ state: "planned" }],
      });
      const step = planned.next_steps.find((candidate) => candidate.action === "approve");
      if (step?.action !== "approve") throw new Error("Expected an approval grant");
      grant = step.grant;
    }
    expect(sends).toHaveLength(0);
    for (const mode of ["human", "agent", "request"] as const) {
      const success = await run(mode, true, ["--approve", grant]);
      expect(success).toEqual(await run(mode, false, ["--approve", grant]));
      expect(success.exit).toBe(0);
      expect(success.stderr).toBe("");
      expect(success.stdout).toContain("succeeded");
    }
    expect(sends).toEqual(
      Array(6).fill({ ref: "main", inputs: { key: "001" }, return_run_info: true }),
    );
    dropConnection = true;
    const interrupted = await run("request", true, ["--approve", grant]);
    expect(interrupted.exit).toBe(1);
    expect(interrupted.stderr).toBe("");
    expect(JSON.parse(interrupted.stdout)).toMatchObject({
      status: "error",
      error: { code: "actions.network" },
      effects: [{ state: "unknown", details: { transmitted: true } }],
      next_steps: [],
    });
    expect(sends).toHaveLength(7);
  } finally {
    server.stop(true);
    await rm(directory, { recursive: true, force: true });
  }
}, 15_000);
