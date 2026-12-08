import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Console, Effect, FileSystem, Path, Stdio } from "effect";
import { createCommandCatalog } from "../packages/forgejo/src/catalog";
import {
  createPairedCommandReferences,
  renderPairedBunxCommand,
  renderPairedCommandReference,
  renderPairedVersionSupport,
} from "../packages/forgejo-cli/src/paired-skill";
import { schemaVersion } from "../packages/forgejo/src/runtime";
import { cliVersion } from "../packages/forgejo-cli/src/version";

const generate = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;
  const templatePath = path.resolve(import.meta.dir, "../skills/forgejo/SKILL.template.md");
  const outputPath = path.resolve(import.meta.dir, "../skills/forgejo/SKILL.md");
  const referenceMarker = "<!-- GENERATED_COMMAND_REFERENCE -->";
  const versionMarker = "<!-- GENERATED_VERSION_SUPPORT -->";
  const bunxMarker = "<!-- GENERATED_BUNX_COMMAND -->";
  const catalog = createCommandCatalog();

  const template = yield* fs.readFileString(templatePath);
  for (const marker of [referenceMarker, versionMarker, bunxMarker])
    if (!template.includes(marker))
      return yield* Effect.fail(new Error(`paired_skill.template_marker_missing:${marker}`));
  const output = template
    .replace(versionMarker, renderPairedVersionSupport(cliVersion, schemaVersion))
    .replace(bunxMarker, renderPairedBunxCommand(cliVersion))
    .replace(referenceMarker, renderPairedCommandReference(catalog));
  const existing = yield* fs.readFileString(outputPath).pipe(Effect.orElseSucceed(() => undefined));
  if (args.includes("--check")) {
    if (existing !== output)
      return yield* Effect.fail(new Error("paired_skill.generated_artifact_out_of_date"));
  } else if (existing !== output) {
    yield* fs.writeFileString(outputPath, output);
  }

  yield* Console.log(
    `Paired skill pins forgejo v${cliVersion} with ${createPairedCommandReferences(catalog).length} command references.`,
  );
});

BunRuntime.runMain(generate.pipe(Effect.provide(BunServices.layer)));
