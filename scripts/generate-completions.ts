import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Console, Effect, FileSystem, Path, Stdio } from "effect";
import { createCommandCatalog } from "../packages/forgejo/src/catalog";
import { renderCompletions } from "../packages/forgejo-cli/src/completions";

const generate = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;
  const check = args.includes("--check");
  const outputIndex = args.indexOf("--output");
  const outputDirectory =
    outputIndex >= 0 ? args[outputIndex + 1] : path.resolve(import.meta.dir, "../completions");
  if (!outputDirectory)
    return yield* Effect.fail(new Error("completions.output_directory_required"));

  const completions = renderCompletions(createCommandCatalog());
  const files = [
    ["forgejo.bash", completions.bash],
    ["_forgejo", completions.zsh],
    ["forgejo.fish", completions.fish],
  ] as const;

  if (check) {
    for (const [name, content] of files) {
      const existing = yield* fs
        .readFileString(path.join(outputDirectory, name))
        .pipe(Effect.orElseSucceed(() => undefined));
      if (existing !== content)
        return yield* Effect.fail(new Error(`completions.generated_artifact_out_of_date:${name}`));
    }
  } else {
    yield* fs.makeDirectory(outputDirectory, { recursive: true });
    yield* Effect.forEach(
      files,
      ([name, content]) => fs.writeFileString(path.join(outputDirectory, name), content),
      {
        concurrency: "unbounded",
        discard: true,
      },
    );
  }

  yield* Console.log(`Generated ${files.length} completion scripts in ${outputDirectory}.`);
});

BunRuntime.runMain(generate.pipe(Effect.provide(BunServices.layer)));
