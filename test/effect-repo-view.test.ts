import { describe, expect, test } from "bun:test";
import { Effect, Schema } from "effect";
import {
  createCommandCatalog,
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
