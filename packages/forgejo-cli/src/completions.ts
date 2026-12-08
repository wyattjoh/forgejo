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
  return {
    bash: preserveBashBareFlags(generate(tree, "bash", "forgejo.bash"), tree),
    // Unlike Effect's optional flag values, Forgejo accepts a separate grant, and Request
    // mode rejects the attached spelling altogether. Keep Zsh's optional argument spec.
    zsh: generate(tree, "zsh", "_forgejo").replaceAll("--approve=-[", "--approve["),
    fish: preserveFishSelectors(generate(tree, "fish", "forgejo.fish"), tree),
  };
}

function generate(
  tree: Completions.CommandDescriptor,
  shell: keyof CompletionScripts,
  file: string,
): string {
  // The packaged static script is the installation entry point, not Effect's --completions flag.
  return `${Completions.generate("forgejo", shell, tree).replace(
    /# Installation:\n(?:#   .*\n)+/,
    `# Generated from the Forgejo command catalog; do not edit.\n# Install completions/${file} for ${shell}.\n`,
  )}\n`;
}

function preserveBashBareFlags(script: string, tree: Completions.CommandDescriptor): string {
  const familyCases = tree.subcommands
    .filter(({ subcommands }) => subcommands.length)
    .map(
      ({ name, subcommands }) =>
        `    ${name}) suggestions="${subcommands.map((child) => child.name).join(" ")} --agent" ;;\n`,
    )
    .join("");
  // Merge the old prefix suggestions after the generated candidates, even at a leaf.
  return script.replace("\n_forgejo()\n", "\n_forgejo_effect()\n").replace(
    "complete -F _forgejo forgejo",
    `_forgejo() {
  _forgejo_effect "$@"
  local suggestions candidate existing i
  if (( COMP_CWORD == 1 )); then
    suggestions="--version"
  else
    case "\${COMP_WORDS[1]}" in
${familyCases}      *) suggestions="--agent --dry-run --approve --input-output" ;;
    esac
    for ((i = 1; i + 1 < COMP_CWORD; i++)); do
      if [[ "\${COMP_WORDS[i]}" == --input-output && "\${COMP_WORDS[i+1]}" == json ]]; then
        suggestions="$suggestions --dry-run --approve"
        break
      fi
    done
  fi
  while IFS= read -r candidate; do
    for existing in "\${COMPREPLY[@]}"; do
      [[ "$existing" == "$candidate" ]] && continue 2
    done
    COMPREPLY+=("$candidate")
  done < <(compgen -W "$suggestions" -- "$2")
  return 0
}
complete -F _forgejo forgejo`,
  );
}

function preserveFishSelectors(script: string, tree: Completions.CommandDescriptor): string {
  const standalone = tree.subcommands.filter(({ subcommands }) => !subcommands.length);
  const standaloneCases = standalone.length
    ? `                    case ${standalone.map(({ name }) => name).join(" ")}\n                        break\n`
    : "";
  // Effect's Fish predicates match any word (including option values) as a command. Match
  // the actual selector instead, including Request flags before it, and stop at the leaf.
  const selector = `function __forgejo_completion_at
    set -l tokens (commandline -opc)
    set -e tokens[1]
    set -l selector
    set -l skip_value 0
    for token in $tokens
        if test $skip_value -eq 1
            set skip_value 0
            continue
        end
        switch "$token"
            case --input-output --approve
                set skip_value 1
            case '-*'
                continue
            case '*'
                set -a selector "$token"
                if test (count $selector) -eq 2
                    break
                end
                switch "$token"
${standaloneCases}                end
        end
    end
    test (string join / -- forgejo $selector) = (string join / -- forgejo $argv)
end

`;
  return script
    .replace("\ncomplete -c forgejo", `\n${selector}complete -c forgejo`)
    .replaceAll("-n '__fish_use_subcommand", "-n '__forgejo_completion_at")
    .replace(
      /-n '__fish_seen_subcommand_from ([\w-]+)(?:; and (?:not __fish_seen_subcommand_from [\w -]+|__fish_seen_subcommand_from ([\w-]+)))?/g,
      (_, family: string, leaf: string | undefined) =>
        `-n '__forgejo_completion_at ${family}${leaf ? ` ${leaf}` : ""}`,
    );
}
