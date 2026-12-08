import { expect, test } from "bun:test";
import { connectForgejo } from "../packages/forgejo/src/index";
import type { CommandOutcome } from "../packages/forgejo/src/runtime";

const swagger = Bun.file(new URL("../swagger.v1.json", import.meta.url));
const input = { repo: "alice/demo", workflow: "ci.yml", ref: "main" };
const path = "/api/v1/repos/alice/demo/actions/workflows/ci.yml/dispatches";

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
      switch (new URL(request.url).pathname) {
        case "/api/v1/version":
          return Response.json({ version: "16.0.5" });
        case "/api/v1/user":
          return Response.json({ id: 1, login: "alice" });
        case "/swagger.v1.json":
          return new Response(swagger);
        case path:
          expect(request.method).toBe("POST");
          writes++;
          received.resolve();
          await release.promise;
          return new Response(null, { status: 204 });
        default:
          return new Response(null, { status: 404 });
      }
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
