import { expect, test } from "bun:test";
import { connectForgejo } from "../packages/forgejo/src/index";
import type { CommandOutcome } from "../packages/forgejo/src/runtime";

const swagger = Bun.file(new URL("../swagger.v1.json", import.meta.url));
const input = { repo: "alice/demo", workflow: "ci.yml", ref: "main" };
const path = "/api/v1/repos/alice/demo/actions/workflows/ci.yml/dispatches";

function inspect(path: string): Response | undefined {
  if (path === "/api/v1/version") return Response.json({ version: "16.0.5" });
  if (path === "/api/v1/user") return Response.json({ id: 1, login: "alice" });
  if (path === "/swagger.v1.json") return new Response(swagger);
}

function approval(outcome: CommandOutcome): string {
  const step = outcome.next_steps.find((candidate) => candidate.action === "approve");
  if (step?.action !== "approve") throw new Error("Expected an approval grant");
  return step.grant;
}

test("the Promise client distinguishes an interrupted dispatch from a command never sent", async () => {
  const received = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let writes = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const target = new URL(request.url).pathname;
      if (target !== path) return inspect(target) ?? new Response(null, { status: 404 });
      expect(request.method).toBe("POST");
      writes++;
      received.resolve();
      await release.promise;
      return new Response(null, { status: 204 });
    },
  });
  const controller = new AbortController();
  try {
    const client = await connectForgejo({
      host: `http://127.0.0.1:${server.port}`,
      token: "loopback-token",
      signal: controller.signal,
      effectWorkflowDispatch: true,
    });
    const plan = await client.invoke("workflow run", input);
    const call = client.invoke("workflow run", input, { approval: approval(plan) });
    await Promise.race([
      received.promise,
      call.then((outcome) => {
        throw new Error(
          `Dispatch completed before the fake Host received it: ${outcome.error?.code}`,
        );
      }),
    ]);
    controller.abort();
    expect(await call).toMatchObject({
      status: "error",
      error: { code: "actions.cancelled" },
      effects: [{ action: "workflow.dispatch", state: "unknown", details: { transmitted: true } }],
      next_steps: [],
    });
    expect(writes).toBe(1);
    const alreadyAborted = await client.invoke("workflow run", input, { approval: approval(plan) });
    expect(alreadyAborted).toMatchObject({ error: { code: "command.cancelled" }, effects: [] });
    expect(writes).toBe(1);
  } finally {
    release.resolve();
    server.stop(true);
  }
});

test("guarded REST writes do not follow redirects or confuse failed lookups with possible writes", async () => {
  const observed: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      const inspected = inspect(path);
      if (inspected) return inspected;
      observed.push(`${request.method} ${path}`);
      if (path === "/api/v1/repos/alice/demo/milestones")
        return new Response(null, { status: 503 });
      if (path === "/api/v1/repos/alice/demo/issues")
        return new Response(null, { status: 307, headers: { Location: "/resend" } });
      return new Response(null, { status: 404 });
    },
  });
  try {
    const host = `http://127.0.0.1:${server.port}`;
    const client = await connectForgejo({ host, token: "loopback-token", effectWrites: true });
    const approved = async (command: string, input: Record<string, unknown>) =>
      client.invoke(command, input, { approval: approval(await client.invoke(command, input)) });
    const lookup = await approved("issue create", {
      repo: "alice/demo",
      title: "new",
      milestone: "v1",
    });
    expect(lookup).toMatchObject({
      error: { code: "issue.request_failed" },
      effects: [{ state: "planned" }],
    });
    const write = await approved("api", {
      endpoint: "/repos/alice/demo/issues",
      method: "POST",
      field: ["title=new"],
    });
    expect(write).toMatchObject({
      error: { code: "api.network" },
      effects: [{ state: "unknown", details: { transmitted: true } }],
      next_steps: [],
    });
    expect(observed).toEqual([
      "GET /api/v1/repos/alice/demo/milestones",
      "POST /api/v1/repos/alice/demo/issues",
    ]);
  } finally {
    server.stop(true);
  }
});

test.each([
  [false, "malformed", "issue.invalid_response"],
  [true, "malformed", "issue.invalid_response"],
  [false, "interrupted", "issue.network"],
  [true, "interrupted", "issue.network"],
  [true, "oversized", "issue.request_failed"],
  [false, "gateway-timeout", "issue.request_failed"],
  [true, "gateway-timeout", "issue.request_failed"],
  [true, "oversized-timeout", "issue.request_failed"],
  [true, "refused", "auth.required"],
] as const)(
  "an unreadable label answer preserves the earlier issue edit (staged writes: %s; %s)",
  async (effectWrites, answer, errorCode) => {
    const requests: string[] = [];
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(request, upstream) {
        const path = new URL(request.url).pathname;
        const inspected = inspect(path);
        if (inspected) return inspected;
        const route = `${request.method} ${path}`;
        requests.push(route);
        if (route === "PATCH /api/v1/repos/alice/demo/issues/7")
          return Response.json({ number: 7, title: "updated", state: "open" });
        if (route === "DELETE /api/v1/repos/alice/demo/issues/7/labels") {
          if (answer === "malformed") return new Response("{malformed", { status: 200 });
          if (answer === "refused") return new Response(null, { status: 403 });
          if (answer === "gateway-timeout") return new Response(null, { status: 504 });
          if (answer === "oversized" || answer === "oversized-timeout")
            return new Response(new Uint8Array(16 * 1024 * 1024 + 1), {
              status: answer === "oversized" ? 200 : 504,
            });
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new TextEncoder().encode("{"));
                setTimeout(() => void upstream.stop(true), 50);
              },
            }),
          );
        }
        return new Response(null, { status: 404 });
      },
    });
    try {
      const client = await connectForgejo({
        host: `http://127.0.0.1:${server.port}`,
        token: "loopback-token",
        effectWrites,
      });
      const input = { repo: "alice/demo", index: 7, title: "updated", label: [] };
      const grant = approval(await client.invoke("issue edit", input));
      const uncertain = effectWrites && answer !== "refused";
      expect(await client.invoke("issue edit", input, { approval: grant })).toMatchObject({
        result: { title: "updated" },
        error: { code: errorCode },
        effects: [
          { action: "issue.edit", state: "succeeded" },
          {
            action: "issue.labels.replace",
            state: uncertain ? "unknown" : "failed",
            details: uncertain ? { transmitted: true } : {},
          },
        ],
        next_steps: [],
      });
      expect(requests).toEqual([
        "PATCH /api/v1/repos/alice/demo/issues/7",
        "DELETE /api/v1/repos/alice/demo/issues/7/labels",
      ]);
    } finally {
      server.stop(true);
    }
  },
);

test("a lost pull request creation answer leaves label and reviewer effects unattempted", async () => {
  const requests: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      const inspected = inspect(path);
      if (inspected) return inspected;
      requests.push(`${request.method} ${path}`);
      return new Response(null, { status: 307, headers: { Location: "/resend" } });
    },
  });
  try {
    const client = await connectForgejo({
      host: `http://127.0.0.1:${server.port}`,
      token: "loopback-token",
      effectWrites: true,
    });
    const input = {
      repo: "alice/demo",
      title: "PR",
      head: "feature",
      base: "main",
      label: ["bug"],
      reviewer: ["bob"],
    };
    const grant = approval(await client.invoke("pr create", input));
    expect(await client.invoke("pr create", input, { approval: grant })).toMatchObject({
      error: { code: "pull_request.network" },
      effects: [
        { action: "pull_request.create", state: "unknown", details: { transmitted: true } },
        { action: "pull_request.labels.replace", state: "planned", details: {} },
        { action: "pull_request.reviewers.request", state: "planned", details: {} },
      ],
      next_steps: [],
    });
    expect(requests).toEqual(["POST /api/v1/repos/alice/demo/pulls"]);
  } finally {
    server.stop(true);
  }
});

test.each([307, 504])(
  "a merge observed after an uncertain response (%s) does not confirm branch deletion",
  async (status) => {
    const requests: string[] = [];
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(request) {
        const path = new URL(request.url).pathname;
        const inspected = inspect(path);
        if (inspected) return inspected;
        requests.push(`${request.method} ${path}`);
        if (request.method === "POST")
          return new Response(null, {
            status,
            ...(status === 307 ? { headers: { Location: "/resend" } } : {}),
          });
        return Response.json({
          number: 7,
          title: "PR",
          state: "closed",
          merged: true,
          base: { ref: "main" },
          head: { ref: "feature", sha: "abc" },
        });
      },
    });
    try {
      const client = await connectForgejo({
        host: `http://127.0.0.1:${server.port}`,
        token: "loopback-token",
        effectWrites: true,
      });
      const input = { repo: "alice/demo", index: 7, squash: true, delete_branch: true };
      const grant = approval(await client.invoke("pr merge", input));
      expect(await client.invoke("pr merge", input, { approval: grant })).toMatchObject({
        error: { code: status === 307 ? "pull_request.network" : "pull_request.request_failed" },
        effects: [
          { action: "pull_request.merge", state: "succeeded" },
          { action: "branch.delete", state: "unknown", details: { transmitted: true } },
        ],
        next_steps: [],
      });
      expect(requests).toEqual([
        "POST /api/v1/repos/alice/demo/pulls/7/merge",
        "GET /api/v1/repos/alice/demo/pulls/7",
      ]);
    } finally {
      server.stop(true);
    }
  },
);
