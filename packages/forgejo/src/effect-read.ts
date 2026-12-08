import { Effect } from "effect";
import type { CapabilitySet, CommandDefinition } from "./runtime";

type Result = Awaited<ReturnType<CommandDefinition["handler"]>>;
type CommandProgram = (
  input: Record<string, unknown>,
  capabilities: CapabilitySet,
) => Effect.Effect<Result, unknown>;

const programs = new WeakMap<CommandDefinition["handler"], CommandProgram>();

/**
 * Adapts an existing Promise I/O capability without changing the errors its callers see.
 * @param call The deferred capability operation.
 * @returns An Effect retaining the original rejection as its typed failure.
 */
export const commandIO = <A>(call: () => Promise<A>): Effect.Effect<A, unknown> =>
  Effect.tryPromise({ try: call, catch: (error) => error });

/**
 * Attaches a native command program without changing the public catalog's Promise/Zod shape.
 * @param definition Shared catalog metadata and validation.
 * @param run Effect program using the same injected capabilities as the Promise surface.
 * @returns A public definition with its compatible Promise handler.
 */
export function defineCommand(
  definition: Omit<CommandDefinition, "handler">,
  run: CommandProgram,
): CommandDefinition {
  const handler: CommandDefinition["handler"] = (input, capabilities) =>
    Effect.runPromise(run(input, capabilities));
  programs.set(handler, run);
  return { ...definition, handler };
}

/**
 * Retrieves a registered program, adapting caller-supplied Promise handlers at the boundary.
 * @param definition The selected public definition, including the handler's receiver.
 * @returns The program the shared executor invokes once.
 */
export function commandProgram(definition: CommandDefinition): CommandProgram {
  return (
    programs.get(definition.handler) ??
    ((input, capabilities) => commandIO(() => definition.handler(input, capabilities)))
  );
}

/**
 * Existing adapter spelling for a Promise read capability.
 */
export const readIO = commandIO;

/**
 * Existing adapter spelling for a native read program.
 */
export const defineRead = defineCommand;
