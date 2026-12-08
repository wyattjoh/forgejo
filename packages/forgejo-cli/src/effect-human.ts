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

type OnCommand = (
  name: string,
  positionals: string[],
  options: Record<string, unknown>,
  approval: (boolean | string)[],
) => void;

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

/**
 * Builds the shared Effect command tree without running a handler or acquiring platform services.
 *
 * @param leaves The catalog's Human-mode argument and flag metadata.
 * @param descriptions One-line descriptions keyed by command family.
 * @param onCommand Optional callback to receive parsed input when the tree is run.
 * @returns The Effect command tree and the set of family names used by argv normalization.
 */
export function makeEffectHuman(
  leaves: HumanLeaf[],
  descriptions: Record<string, string>,
  onCommand?: OnCommand,
) {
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
        flags[camel] = presenceFlag(Flag.Boolean(key)).pipe(
          Flag.map((present) => present || undefined),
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
                Flag.map((values) => lastOrAll(values, leaf.repeated.includes(spec))),
              );
      }
    }
    const command = Command.make(name ?? family!, { flags, params }, (parsed) =>
      Effect.sync(() => {
        const approve = parsed.flags.approve;
        const approvals = Array.isArray(approve)
          ? approve.map((value: string) => (value === bareApproval ? true : value))
          : [];
        onCommand?.(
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
  return { program, families };
}

/** Parses Human argv with catalog-derived Effect commands and the legacy output channels. */
export async function parseEffectHuman(
  argv: string[],
  leaves: HumanLeaf[],
  descriptions: Record<string, string>,
  version: string,
  stdout: (text: string) => void,
  stderr: (text: string) => void,
  onCommand: OnCommand,
): Promise<string | undefined> {
  const { program, families } = makeEffectHuman(leaves, descriptions, onCommand);
  const formatter = CliOutput.defaultFormatter({ colors: false });
  const helpFlag = {
    ...GlobalFlag.Help,
    flag: presenceFlag(GlobalFlag.Help.flag),
  };
  const versionFlag = GlobalFlag.Action({
    flag: presenceFlag(Flag.Boolean("version")).pipe(
      Flag.withAlias("V"),
      Flag.withDescription("Show the version and the commit it was built on"),
    ),
    run: () => Effect.sync(() => stdout(`${version}\n`)),
  });
  // In Commander a delimiter ahead of a selector still allows the subcommand to be chosen,
  // but suppresses option parsing in that command. Effect needs the delimiter after the selector.
  const rootDelimited = argv[0] === "--";
  const familyDelimited = !rootDelimited && families.has(argv[0] ?? "") && argv[1] === "--";
  let selected = argv;
  if (rootDelimited) selected = argv.slice(1);
  else if (familyDelimited) selected = [argv[0]!, ...argv.slice(2)];
  const selectorLength =
    selectLeaf(selected, leaves)?.name.split(" ").length ??
    (families.has(selected[0] ?? "") ? 1 : 0);
  const operands =
    rootDelimited || familyDelimited
      ? [...selected.slice(0, selectorLength), "--", ...selected.slice(selectorLength)]
      : selected;
  // Commander recognizes the implicit `help [command]` alias, with a help-error exit code.
  const helpIndex = helpPosition(selected, families);
  const helpTarget =
    helpIndex < 0
      ? []
      : selected.slice(helpIndex + 1, helpIndex + 2).filter((name) => !name.startsWith("-"));
  const helpPath = [...selected.slice(0, Math.max(helpIndex, 0)), ...helpTarget];
  const validHelpPath =
    helpPath.length === 0 ||
    families.has(helpPath.join(" ")) ||
    leaves.some((leaf) => leaf.name === helpPath.join(" "));
  let arguments_ = operands;
  if (helpIndex >= 0) arguments_ = validHelpPath ? [...helpPath, "--help"] : helpPath;
  // Commander sees its root version option before leaf options and the synthetic help alias.
  // Attached values and operands after the delimiter are not version requests.
  const delimiter = argv.indexOf("--");
  const versionRequested = argv
    .slice(0, delimiter < 0 ? undefined : delimiter)
    .some((token) => token === "--version" || token.startsWith("-V"));
  const normalized = versionRequested ? ["--version=true"] : normalizeValues(arguments_, leaves);
  if (typeof normalized === "string") {
    stderr(`${normalized}\n`);
    return normalized;
  }
  const result = await Effect.runPromise(
    Effect.result(
      Command.runWith(program, { version })(normalized).pipe(
        Effect.provide(parserEnvironment),
        Effect.provideService(CliConfig.CliConfig, { builtIns: [versionFlag, helpFlag] }),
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
  return helpIndex >= 0 && !versionRequested ? "Help requested" : undefined;
}

/** Counts a boolean switch by presence, so a repeated or valueless spelling means true. */
function presenceFlag(flag: Flag.Flag<boolean>): Flag.Flag<boolean> {
  return flag.pipe(
    Flag.withoutNegation,
    Flag.atLeast(0),
    Flag.map((values) => values.length > 0),
  );
}

/** Keeps every value of a repeatable flag, or only the last of a single-value flag. */
function lastOrAll(
  values: readonly string[],
  repeated: boolean,
): string | readonly string[] | undefined {
  if (!repeated) return values.at(-1);
  return values.length ? values : undefined;
}

/** Finds the implicit `help` alias position, or -1 when the argv does not request it. */
function helpPosition(selected: string[], families: Map<string, unknown>): number {
  if (selected[0] === "help") return 0;
  if (families.has(selected[0] ?? "") && selected[1] === "help") return 1;
  return -1;
}

function selectLeaf(argv: string[], leaves: HumanLeaf[]): HumanLeaf | undefined {
  const familyAndLeaf = argv.slice(0, 2).join(" ");
  return leaves.find(({ name }) => name === argv[0] || name === familyAndLeaf);
}

const negativeNumber = /^-(\d+|\d*\.\d+)([eE][+-]?\d+)?$/;

function normalizeValues(argv: string[], leaves: HumanLeaf[]): string[] | string {
  // Commander consumes the next token for a required flag even when it looks like another
  // flag. Effect's lexer interprets such tokens (including global -h/--help) independently.
  // Attach those values, and preserve Commander's separate spelling for optional --approve.
  const leaf = selectLeaf(argv, leaves);
  const flagValues = new Map(
    leaf?.options.map(([spec]) => {
      const [flag, metavar] = spec.split(" ");
      return [flag, metavar] as const;
    }),
  );
  for (const flag of ["--help", "--version", "-h"]) flagValues.set(flag, undefined);
  const normalized: string[] = [];
  let rejected: string | undefined;
  let delimiter = argv.length;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    const next = argv[i + 1];
    if (token === "--") {
      delimiter = i;
      break;
    }
    const [flag] = token.split("=", 1);
    const metavar = flagValues.get(flag);
    // Effect expands short clusters even when their first option is unknown. Do not allow
    // an embedded global `V` or `h` to answer what Commander considers an invalid option.
    const unknownShort = /^-[^-]/.test(token) && token !== "-h" && !negativeNumber.test(token);
    // If a required option consumed the delimiter, remaining leaf options are still parsed,
    // but the root never saw its version flag past that delimiter.
    if (
      token === "--version" ||
      (flagValues.has(flag) && metavar === undefined && flag !== token) ||
      unknownShort
    ) {
      rejected ??= token;
      continue;
    }
    const optionalValue =
      metavar?.startsWith("[") &&
      next !== undefined &&
      (!next.startsWith("-") || next === "-" || negativeNumber.test(next));
    if (flag === token && next !== undefined && (metavar?.startsWith("<") || optionalValue)) {
      normalized.push(`${token}=${next}`);
      i++;
    } else if (flagValues.has(flag) && metavar === undefined) {
      // Effect consumes `--flag false` as a boolean value. Commander treats the switch
      // as complete before the following operand, so attach the implicit true value.
      normalized.push(`${token === "-h" ? "--help" : token}=true`);
    } else normalized.push(token);
  }
  if (rejected !== undefined && !normalized.includes("--help=true"))
    return `error: unknown option '${rejected}'`;
  return [...normalized, ...argv.slice(delimiter)];
}
