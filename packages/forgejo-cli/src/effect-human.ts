import { Effect, FileSystem, Layer, Option, Path, Stdio, Terminal } from "effect";
import {
  Argument,
  CliConfig,
  type CliError,
  CliOutput,
  Command,
  Flag,
  GlobalFlag,
} from "effect/cli";
import { ChildProcessSpawner } from "effect/process";
import type { OptionDefinition } from "./cli";

/** A catalog leaf projected into the existing Human argv surface. */
export type HumanLeaf = {
  name: string;
  description: string;
  positional: string;
  options: OptionDefinition[];
  repeated: string[];
};

const bareApproval = "\0";

// The CLI runner includes wizard, file, and subprocess facilities in its environment.
// This adapter enables only help/version and string/boolean params; no platform I/O is exposed.
const parserEnvironment = Layer.mergeAll(
  FileSystem.layerNoop({}),
  Path.layer,
  Stdio.layerTest({}),
  Layer.succeed(
    Terminal.Terminal,
    Terminal.make({
      columns: Effect.succeed(80),
      rows: Effect.succeed(24),
      size: Effect.die("Interactive parsing is not enabled"),
      readInput: Effect.die("Interactive parsing is not enabled"),
      readLine: Effect.die("Interactive parsing is not enabled"),
      display: () => Effect.void,
    }),
  ),
  Layer.succeed(
    ChildProcessSpawner.ChildProcessSpawner,
    ChildProcessSpawner.make(() => Effect.die("Subprocess parsing is not enabled")),
  ),
);

/** Parses Human argv with catalog-derived Effect commands and the legacy output channels. */
export async function parseEffectHuman(
  argv: string[],
  leaves: HumanLeaf[],
  descriptions: Record<string, string>,
  version: string,
  stdout: (text: string) => void,
  stderr: (text: string) => void,
  onCommand: (
    name: string,
    positionals: string[],
    options: Record<string, unknown>,
    approval: (boolean | string)[],
  ) => void,
): Promise<string | undefined> {
  type Subcommand = Command.Command<string, never, unknown, CliError.CliError>;
  const families = new Map<string, Subcommand[]>();
  const children: Subcommand[] = [];
  for (const leaf of leaves) {
    const [family, name] = leaf.name.split(" ");
    const flags: Record<string, Flag.Flag<unknown>> = {};
    const positionals = [...leaf.positional.matchAll(/([<[])([^>\]]+)[>\]]/g)];
    const params = positionals.map((match) => {
      const arg = Argument.String(match[2]!);
      return match[1] === "<" ? arg : Argument.optional(arg);
    });
    for (const [spec, description] of leaf.options) {
      const [spelling, metavar] = spec.split(" ");
      const key = spelling!.slice(2);
      const camel = key.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase());
      if (metavar === undefined) {
        flags[camel] = Flag.Boolean(key).pipe(
          Flag.withoutNegation,
          Flag.atLeast(0),
          Flag.map((values) => (values.length > 0 ? true : undefined)),
          Flag.withDescription(description ?? ""),
        );
      } else {
        const flag = Flag.String(key).pipe(
          Flag.withMetavar(metavar.slice(1, -1)),
          Flag.withDescription(description ?? ""),
        );
        flags[camel] =
          key === "approve"
            ? flag.pipe(Flag.withOptionalValue(bareApproval), Flag.atLeast(0))
            : flag.pipe(
                Flag.atLeast(0),
                Flag.map((values) =>
                  leaf.repeated.includes(spec)
                    ? values.length
                      ? values
                      : undefined
                    : values.at(-1),
                ),
              );
      }
    }
    const command = Command.make(name ?? family!, { flags, params }, (parsed) =>
      Effect.sync(() => {
        const approve = parsed.flags.approve;
        const approvals = Array.isArray(approve)
          ? approve.map((value: string) => (value === bareApproval ? true : value))
          : [];
        onCommand(
          leaf.name,
          parsed.params.flatMap((value) =>
            typeof value === "string" ? [value] : Option.toArray(value),
          ),
          parsed.flags,
          approvals,
        );
      }),
    ).pipe(Command.withDescription(leaf.description));
    if (name === undefined) children.push(command);
    else {
      const siblings = families.get(family!) ?? [];
      siblings.push(command);
      families.set(family!, siblings);
    }
  }
  for (const [family, subcommands] of families) {
    children.push(
      Command.make(family).pipe(
        Command.withDescription(descriptions[family] ?? ""),
        Command.withSubcommands(subcommands),
      ),
    );
  }
  const program = Command.make("forgejo").pipe(
    Command.withDescription("A safe CLI for Forgejo"),
    Command.withSubcommands(children),
  );
  const formatter = CliOutput.defaultFormatter({ colors: false });
  const versionFlag = GlobalFlag.Action({
    flag: Flag.Boolean("version").pipe(
      Flag.withoutNegation,
      Flag.withDefault(false),
      Flag.withAlias("V"),
      Flag.withDescription("Show the version and the commit it was built on"),
    ),
    run: () => Effect.sync(() => stdout(`${version}\n`)),
  });
  // Commander recognizes the implicit `help [command]` alias, with a help-error exit code.
  const helpIndex =
    argv[0] === "help" ? 0 : families.has(argv[0] ?? "") && argv[1] === "help" ? 1 : -1;
  const helpTarget =
    helpIndex < 0
      ? []
      : argv.slice(helpIndex + 1, helpIndex + 2).filter((name) => !name.startsWith("-"));
  const helpPath = [...argv.slice(0, Math.max(helpIndex, 0)), ...helpTarget];
  const validHelpPath =
    helpPath.length === 0 ||
    families.has(helpPath.join(" ")) ||
    leaves.some((leaf) => leaf.name === helpPath.join(" "));
  const arguments_ = helpIndex < 0 ? argv : validHelpPath ? [...helpPath, "--help"] : helpPath;
  const normalized = normalizeValues(arguments_, leaves);
  if (typeof normalized === "string") {
    stderr(`${normalized}\n`);
    return normalized;
  }
  const result = await Effect.runPromise(
    Effect.result(
      Command.runWith(program, { version })(normalized).pipe(
        Effect.provide(parserEnvironment),
        Effect.provideService(CliConfig.CliConfig, { builtIns: [GlobalFlag.Help, versionFlag] }),
        Effect.provideService(CliOutput.Presenter, {
          present: (event) =>
            Effect.sync(() => {
              if (event._tag === "Version") return stdout(`${version}\n`);
              const help = `${formatter.formatHelpDoc(event.helpDoc)}\n`;
              if (event._tag === "Help")
                return (event.reason === "Requested" ? stdout : stderr)(help);
              stderr(`${formatter.formatErrors(event.errors)}\n${help}`);
            }),
        }),
      ),
    ),
  );
  if (result._tag === "Failure") return result.failure.message;
  return helpIndex >= 0 ? "Help requested" : undefined;
}

function normalizeValues(argv: string[], leaves: HumanLeaf[]): string[] | string {
  // Commander consumes the next token for a required flag even when it looks like another
  // flag. Effect's lexer interprets such tokens (including global -h/--help) independently.
  // Attach those values, and preserve Commander's separate spelling for optional --approve.
  const leaf = leaves.find(({ name }) => name === argv[0] || name === argv.slice(0, 2).join(" "));
  const flagValues = new Map(
    leaf?.options.map(([spec]) => {
      const [flag, metavar] = spec.split(" ");
      return [flag, metavar] as const;
    }),
  );
  for (const flag of ["--help", "--version", "-h", "-V"]) flagValues.set(flag, undefined);
  const normalized: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    const next = argv[i + 1];
    if (token === "--") return [...normalized, ...argv.slice(i)];
    const [flag] = token.split("=", 1);
    const metavar = flagValues.get(flag);
    if (flagValues.has(flag) && metavar === undefined && flag !== token)
      return `error: unknown option '${token}'`;
    const optionalValue =
      metavar?.startsWith("[") &&
      next !== undefined &&
      (!next.startsWith("-") || next === "-" || /^-\d+(?:\.\d+)?$/.test(next));
    if (flag === token && next !== undefined && (metavar?.startsWith("<") || optionalValue)) {
      normalized.push(`${token}=${next}`);
      i++;
    } else normalized.push(token);
  }
  return normalized;
}
