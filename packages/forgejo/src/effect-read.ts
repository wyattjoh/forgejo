import { Effect, Schema, type Result } from "effect";
import type { z } from "zod";
import type { CapabilitySet, CommandDefinition } from "./runtime";

type Result = Awaited<ReturnType<CommandDefinition["handler"]>>;
type CommandProgram = (
  input: Record<string, unknown>,
  capabilities: CapabilitySet,
) => Effect.Effect<Result, unknown>;

type Preflight = NonNullable<CommandDefinition["preflight"]>;
type PreflightProgram = (
  ...args: Parameters<Preflight>
) => Effect.Effect<Awaited<ReturnType<Preflight>>, unknown>;

const programs = new WeakMap<CommandDefinition["handler"], CommandProgram>();
const preflights = new WeakMap<Preflight, PreflightProgram>();
const inputDecoders = new WeakMap<
  CommandDefinition["input"],
  (input: unknown) => Result.Result<Record<string, unknown>, Schema.SchemaError>
>();

/**
 * Associates a public Zod compatibility object with its authored Effect Schema.
 * @param input Public Zod validator and metadata used at compatibility boundaries.
 * @param schema Authoritative decoder for normalized command inputs.
 * @param strict Whether to reject unknown object fields instead of stripping them.
 * @returns The same Zod validator for use in the public catalog.
 */
export function withEffectInput<T extends CommandDefinition["input"]>(
  input: T,
  schema: Schema.Codec<Record<string, unknown>>,
  strict = true,
): T {
  inputDecoders.set(
    input,
    Schema.decodeUnknownResult(schema, { onExcessProperty: strict ? "error" : "ignore" }),
  );
  return input;
}

/**
 * Decodes command input through its native schema, if registered.
 * @param input The command's published validator, also used to preserve legacy issue formatting.
 * @param value The caller's untrusted input.
 * @returns Decoded command fields or Zod-shaped issues for the public error envelope.
 */
export function decodeCommandInput<T extends CommandDefinition["input"]>(
  input: T,
  value: unknown,
): { success: true; data: z.output<T> } | { success: false; issues: z.ZodIssue[] } {
  const decoder = inputDecoders.get(input);
  const decoded = decoder && wireObject(value) ? decoder(value) : undefined;
  if (decoded?._tag === "Success") return { success: true, data: decoded.success as z.output<T> };
  const legacy = input.safeParse(value);
  if (!legacy.success) return { success: false, issues: legacy.error.issues };
  if (decoded?._tag === "Failure")
    return {
      success: false,
      issues: [{ code: "custom", path: [], message: decoded.failure.message }],
    };
  return { success: true, data: legacy.data as z.output<T> };
}

// Promise callers can pass JS-only objects. Zod's strict objects check enumerable
// string keys (including inherited ones); Effect's excess-key check uses own keys.
function wireObject(value: unknown): boolean {
  const seen = new WeakSet<object>();
  const pending: unknown[] = [value];
  while (pending.length) {
    const next = pending.pop();
    if (typeof next !== "object" || next === null || next instanceof Uint8Array) continue;
    if (seen.has(next)) return false;
    seen.add(next);
    const prototype = Object.getPrototypeOf(next);
    if (prototype !== Object.prototype && prototype !== null && prototype !== Array.prototype)
      return false;
    for (const key of Reflect.ownKeys(next)) {
      if (Array.isArray(next) && key === "length") continue;
      const field = Object.getOwnPropertyDescriptor(next, key);
      if (typeof key !== "string" || !field?.enumerable || !("value" in field)) return false;
      pending.push(field.value);
    }
  }
  return true;
}

/**
 * Adapts an existing Promise I/O capability without changing the errors its callers see.
 * @param call The deferred capability operation.
 * @returns An Effect retaining the original rejection as its typed failure.
 */
export const commandIO = <A>(call: () => Promise<A>): Effect.Effect<A, unknown> =>
  Effect.tryPromise({ try: call, catch: (error) => error });

/**
 * Closes a file after its I/O finishes, preserving the rejection precedence of try/finally.
 * @param file Open handle owned by this operation.
 * @param work Deferred file I/O.
 * @returns The result of the work, unless closing the handle failed.
 */
export const closeAfterIO = Effect.fnUntraced(function* <A, E, R>(
  file: { close(): Promise<void> },
  work: Effect.Effect<A, E, R>,
) {
  const exit = yield* Effect.exit(work);
  yield* commandIO(() => file.close());
  if (exit._tag === "Failure") return yield* Effect.failCause(exit.cause);
  return exit.value;
}, Effect.uninterruptible);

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
 * Exposes a native preflight as a public Promise callback while retaining its internal program.
 * @param run Preflight program.
 * @returns A compatible callback that can also be composed by the command runtime.
 */
export function definePreflight(run: PreflightProgram): Preflight {
  const preflight: Preflight = (...args) => Effect.runPromise(run(...args));
  preflights.set(preflight, run);
  return preflight;
}

/**
 * Retrieves a native preflight or adapts a caller-supplied Promise callback with its receiver.
 * @param definition Public command definition.
 * @param preflight Selected callback.
 * @returns The program to execute for preview or before approval.
 */
export function preflightProgram(
  definition: CommandDefinition,
  preflight: Preflight,
): PreflightProgram {
  return (
    preflights.get(preflight) ??
    ((input, capabilities) => commandIO(() => preflight.call(definition, input, capabilities)))
  );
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
