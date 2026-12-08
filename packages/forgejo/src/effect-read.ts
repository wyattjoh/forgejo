import { Effect } from "effect";
import type { CapabilitySet, CommandDefinition } from "./runtime";

type Result = Awaited<ReturnType<CommandDefinition["handler"]>>;
type ReadProgram = (
  input: Record<string, unknown>,
  capabilities: CapabilitySet,
) => Effect.Effect<Result, unknown>;

/**
 * Adapts an existing Promise I/O capability without changing the errors its callers see.
 *
 * @param call The deferred capability operation.
 * @returns An Effect retaining the original rejection as its typed failure.
 */
export const readIO = <A>(call: () => Promise<A>): Effect.Effect<A, unknown> =>
  Effect.tryPromise({ try: call, catch: (error) => error });

/**
 * Attaches a native read program without changing the public catalog's Promise/Zod shape.
 *
 * @param definition Shared catalog metadata and validation.
 * @param run Effect read program using the same injected capabilities as the Promise surface.
 * @returns A public definition with its compatible Promise handler.
 */
export function defineRead(
  definition: Omit<CommandDefinition, "handler">,
  run: ReadProgram,
): CommandDefinition {
  return {
    ...definition,
    handler: (input, capabilities) => Effect.runPromise(run(input, capabilities)),
  };
}
