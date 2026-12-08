import { readFile } from "node:fs/promises";
import { expect, test } from "bun:test";
import { createCommandCatalog } from "../packages/forgejo/src/catalog";
import { renderCompletions } from "../packages/forgejo-cli/src/completions";

const catalog = createCommandCatalog();
const generated = renderCompletions(catalog);
const snapshots = {
  bash: new URL("../completions/forgejo.bash", import.meta.url),
  zsh: new URL("../completions/_forgejo", import.meta.url),
  fish: new URL("../completions/forgejo.fish", import.meta.url),
};

/** Runs a shell syntax check when the shell is installed in the current environment. */
async function checkSyntax(shell: string, arguments_: string[]): Promise<void> {
  const available = Bun.spawn(["sh", "-c", `command -v ${shell}`], {
    stdout: "ignore",
    stderr: "ignore",
  });
  if ((await available.exited) !== 0) return;
  const check = Bun.spawn([shell, ...arguments_], { stdout: "pipe", stderr: "pipe" });
  const exitCode = await check.exited;
  if (exitCode === 0) return;
  throw new Error(await new Response(check.stderr).text());
}

test("generated completion snapshots match the Command catalog", async () => {
  expect(await readFile(snapshots.bash, "utf8")).toBe(generated.bash);
  expect(await readFile(snapshots.zsh, "utf8")).toBe(generated.zsh);
  expect(await readFile(snapshots.fish, "utf8")).toBe(generated.fish);

  for (const definition of catalog) {
    const [family, leaf] = definition.name.split(" ");
    if (!family) continue;
    expect(generated.bash).toContain(family);
    expect(generated.zsh).toContain(family);
    expect(generated.fish).toContain(family);
    if (!leaf) continue;
    expect(generated.bash).toContain(leaf);
    expect(generated.zsh).toContain(leaf);
    expect(generated.fish).toContain(leaf);
  }
});

test("Bash completes leaf-specific flags and preserves the existing safety suggestions", async () => {
  const run = Bun.spawn(
    [
      "bash",
      "-c",
      `source /dev/stdin
       suggest() {
         COMP_WORDS=(forgejo "$@")
         COMP_CWORD=$(($#))
         COMP_LINE="${"${COMP_WORDS[*]}"}"
         COMP_POINT=${"${#COMP_LINE}"}
         _forgejo forgejo "${"${!#}"}"
         printf '%s\\n' "${"${COMPREPLY[*]}"}"
       }
       suggest ''
       suggest issue ''
       suggest api ''
       suggest --input-output json ''
       suggest --ver
       suggest issue cr
       suggest issue create --
       suggest issue create --input-output j
       suggest repo clone owner/repo scr
       suggest issue create --title example ''
       suggest issue create --title example --ag
       suggest issue list --input-output json ''`,
    ],
    { stdin: new Blob([generated.bash]), stdout: "pipe", stderr: "pipe" },
  );
  const [exit, stdout, stderr] = await Promise.all([
    run.exited,
    new Response(run.stdout).text(),
    new Response(run.stderr).text(),
  ]);
  expect(stderr).toBe("");
  expect(exit).toBe(0);
  const [root, family, standalone, request] = stdout.split("\n").map((line) => line.split(" "));
  expect(root).toEqual(expect.arrayContaining(["issue", "--version"]));
  expect(family).toEqual(expect.arrayContaining(["create", "--agent"]));
  expect(standalone).toEqual(
    expect.arrayContaining(["--agent", "--dry-run", "--approve", "--input-output"]),
  );
  expect(request).toEqual(expect.arrayContaining(["issue", "--dry-run", "--approve"]));
  expect(stdout.split(/\s+/)).toEqual(
    expect.arrayContaining([
      "--version",
      "create",
      "--title",
      "--label",
      "--body-file",
      "--agent",
      "--dry-run",
      "--approve",
      "--input-output",
      "json",
      "scripts",
    ]),
  );
  expect(stdout).not.toContain("--clear-labels");
  const lines = stdout.trimEnd().split("\n");
  expect(lines.at(-3)?.split(" ")).toEqual(expect.arrayContaining(["--agent", "create"]));
  expect(lines.at(-2)).toBe("--agent");
  expect(lines.at(-1)?.split(" ")).toEqual(expect.arrayContaining(["--dry-run", "--approve"]));
});

test.skipIf(!Bun.which("fish"))(
  "Fish completes catalog flags, repeatable options, and argument values",
  async () => {
    const run = Bun.spawn(
      [
        "fish",
        "--no-config",
        "-c",
        `source $argv[1]
       for probe in 'forgejo --ver' 'forgejo issue cr' 'forgejo issue create --' 'forgejo issue create --input-output j' 'forgejo issue create --label bug --lab' 'forgejo repo clone owner/repo scr' 'forgejo --input-output json --dry' 'forgejo --input-output json --app' 'forgejo issue create --title edit --clear'
         complete -C "$probe"
       end`,
        snapshots.fish.pathname,
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    const [exit, stdout, stderr] = await Promise.all([
      run.exited,
      new Response(run.stdout).text(),
      new Response(run.stderr).text(),
    ]);
    expect(stderr).toBe("");
    expect(exit).toBe(0);
    const values = stdout.split("\n").map((line) => line.split("\t")[0]);
    expect(values).toEqual(
      expect.arrayContaining([
        "--version",
        "create",
        "--title",
        "--body-file",
        "--agent",
        "--dry-run",
        "--approve",
        "--input-output",
        "json",
        "scripts/",
      ]),
    );
    for (const option of ["--label", "--dry-run", "--approve"])
      expect(values.filter((value) => value === option)).toHaveLength(2);
    expect(values).not.toContain("--clear-labels");
  },
);

test("generated completion scripts pass installed shell syntax checks", async () => {
  await checkSyntax("bash", ["-n", snapshots.bash.pathname]);
  await checkSyntax("zsh", ["-n", snapshots.zsh.pathname]);
  await checkSyntax("fish", ["--no-execute", snapshots.fish.pathname]);
});
