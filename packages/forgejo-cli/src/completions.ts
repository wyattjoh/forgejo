import type { CommandDefinition } from "@wyattjoh/forgejo/internal/runtime";
import { Completions } from "effect/cli";
import { effectHumanMetadata } from "./cli";
import { makeEffectHuman } from "./effect-human";

/**
 * Rendered, static completion scripts for the supported interactive shells.
 */
export type CompletionScripts = {
  bash: string;
  zsh: string;
  fish: string;
};

// These spellings are recognized outside the Human leaf parser. Advertise them without
// enabling Effect's built-in flags or changing the strict Agent/Request argv grammar.
const modeFlags: Completions.FlagDescriptor[] = [
  {
    name: "version",
    aliases: ["V"],
    description: "Print CLI version",
    type: { _tag: "Boolean" },
    negation: false,
  },
  {
    name: "agent",
    aliases: [],
    description: "Emit a typed outcome without prompting or inference",
    type: { _tag: "Boolean" },
    negation: false,
  },
  {
    name: "input-output",
    aliases: [],
    description: "Use strict Request mode",
    type: { _tag: "Choice", values: ["json"] },
  },
];

const pathFlags: Readonly<Record<string, "file" | "directory">> = {
  "body-file": "file",
  dir: "directory",
  input: "file",
  output: "file",
};

/**
 * Renders deterministic static Bash, Zsh, and Fish completions without executing CLI commands.
 *
 * @param catalog Every public command definition.
 * @returns Completion scripts keyed by shell name.
 */
export function renderCompletions(catalog: CommandDefinition[]): CompletionScripts {
  const { leaves, descriptions } = effectHumanMetadata(catalog);
  const { program } = makeEffectHuman(leaves, descriptions);
  const descriptor = Completions.fromCommand(program);
  const repeatable = new Map(
    leaves.map(({ name, repeated }) => [name, new Set(repeated.map((spec) => spec.split(" ")[0]))]),
  );
  function annotate(
    command: Completions.CommandDescriptor,
    path: string,
  ): Completions.CommandDescriptor {
    const flags = command.flags.map((flag) => {
      const pathType = pathFlags[flag.name];
      return {
        ...flag,
        repeatable: flag.name === "approve" || repeatable.get(path)?.has(`--${flag.name}`) === true,
        type: pathType === undefined ? flag.type : { _tag: "Path" as const, pathType },
      };
    });
    const subcommands = command.subcommands.map((child) =>
      annotate(child, path ? `${path} ${child.name}` : child.name),
    );
    // The safety flags are common leaf options, also accepted ahead of the selector in Request mode.
    const safetyFlags = (subcommands[0]?.flags ?? []).filter(
      ({ name }) => name === "approve" || name === "dry-run",
    );
    return {
      ...command,
      flags: [...flags, ...modeFlags, ...safetyFlags],
      arguments: command.arguments.map((argument) =>
        path === "repo clone" && argument.name === "directory"
          ? { ...argument, type: { _tag: "Path", pathType: "directory" } }
          : argument,
      ),
      subcommands,
    };
  }

  const tree = annotate(descriptor, "");
  function generate(shell: keyof CompletionScripts, file: string): string {
    // The packaged static script is the installation entry point, not Effect's --completions flag.
    return `${Completions.generate("forgejo", shell, tree).replace(
      /# Installation:\n(?:#   .*\n)+/,
      `# Generated from the Forgejo command catalog; do not edit.\n# Install completions/${file} for ${shell}.\n`,
    )}\n`;
  }

  return {
    bash: generate("bash", "forgejo.bash"),
    zsh: generate("zsh", "_forgejo"),
    fish: generate("fish", "forgejo.fish"),
  };
}
