import { Context, Effect, Layer, Schema } from "effect";
import { createCommandCatalog } from "./catalog";
import type { CommandOutcome } from "./runtime";

/** Effect-owned authored input contract for the read-only repository metadata tracer. */
export const RepoViewInput = Schema.Struct({
  host: Schema.optional(Schema.String.check(Schema.isMinLength(1))),
  repo: Schema.optional(Schema.String.check(Schema.isMinLength(1))),
});

/** Input accepted by the Effect tracer. */
export type RepoViewInput = typeof RepoViewInput.Type;

/** Existing Promise boundary needed by the isolated Effect tracer. */
export class RepoViewClient extends Context.Service<
  RepoViewClient,
  {
    invoke(command: string, input: Record<string, unknown>): Promise<CommandOutcome>;
  }
>()("@wyattjoh/forgejo/RepoViewClient") {}

/** Runs the existing repo view catalog leaf through Effect with caller-provided dependencies. */
export const repoView = Effect.fn("forgejo.repoView")(function* (
  input: RepoViewInput,
): Effect.fn.Return<CommandOutcome, unknown, RepoViewClient> {
  const decoded = yield* Schema.decodeUnknownEffect(RepoViewInput)(input, {
    onExcessProperty: "error",
  });
  const client = yield* RepoViewClient;
  const definition = createCommandCatalog().find((entry) => entry.name === "repo view");
  if (!definition) return yield* Effect.die(new Error("Missing repo view catalog leaf"));
  // The shared catalog remains authoritative for Promise/Zod consumers and execution behavior.
  const validated = definition.input.safeParse(decoded);
  if (!validated.success) return yield* Effect.die(validated.error);
  return yield* Effect.tryPromise({
    try: () => client.invoke(definition.name, validated.data),
    catch: (cause) => cause,
  });
});

/** Builds a scoped Effect service from the existing Promise client boundary. */
export const repoViewClientLayer = (client: RepoViewClient["Service"]) =>
  Layer.succeed(RepoViewClient, client);
