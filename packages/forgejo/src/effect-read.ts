import { Effect } from "effect";
import type { CapabilitySet, CommandDefinition } from "./runtime";

type Result = Awaited<ReturnType<CommandDefinition["handler"]>>;
type ReadProgram = (
  input: Record<string, unknown>,
  capabilities: CapabilitySet,
) => Effect.Effect<Result, unknown>;

const reads = new WeakMap<CommandDefinition, ReadProgram>();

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
  const leaf: CommandDefinition = {
    ...definition,
    handler: (input, capabilities) => Effect.runPromise(run(input, capabilities)),
  };
  reads.set(leaf, run);
  return leaf;
}

/**
 * Returns a catalog leaf's native read program, if one exists.
 *
 * @param leaf The resolved catalog definition.
 * @returns The Effect program, or undefined for legacy/custom definitions.
 */
export const readProgram = (leaf: CommandDefinition): ReadProgram | undefined => reads.get(leaf);
