import { readFile, writeFile } from "node:fs/promises";
import { createCommandCatalog } from "../packages/forgejo/src/catalog";
import {
  createPairedCommandReferences,
  renderPairedBunxCommand,
  renderPairedCommandReference,
  renderPairedVersionSupport,
} from "../packages/forgejo-cli/src/paired-skill";
import { schemaVersion } from "../packages/forgejo/src/runtime";
import { cliVersion } from "../packages/forgejo-cli/src/version";

const skillRoot = new URL("../skills/forgejo/", import.meta.url);
const catalog = createCommandCatalog();

/** Each generated file, its template, and what replaces the marker the template must hold. */
const artifacts = [
  {
    output: "SKILL.md",
    template: "SKILL.template.md",
    marker: "<!-- GENERATED_VERSION_SUPPORT -->",
    content: renderPairedVersionSupport(cliVersion, schemaVersion),
  },
  {
    output: "references/commands.md",
    template: "references/commands.template.md",
    marker: "<!-- GENERATED_COMMAND_REFERENCE -->",
    content: renderPairedCommandReference(catalog),
  },
  {
    output: "references/setup.md",
    template: "references/setup.template.md",
    marker: "<!-- GENERATED_BUNX_COMMAND -->",
    content: renderPairedBunxCommand(cliVersion),
  },
];

for (const { output, template, marker, content } of artifacts) {
  const source = await readFile(new URL(template, skillRoot), "utf8");
  if (!source.includes(marker)) throw new Error(`paired_skill.template_marker_missing:${marker}`);
  const rendered = source.replace(marker, content);
  const outputPath = new URL(output, skillRoot);
  const existing = await readFile(outputPath, "utf8").catch(() => undefined);
  if (existing === rendered) continue;
  if (process.argv.includes("--check"))
    throw new Error(`paired_skill.generated_artifact_out_of_date:${output}`);
  await writeFile(outputPath, rendered, "utf8");
}

console.log(
  `Paired skill pins forgejo v${cliVersion} with ${createPairedCommandReferences(catalog).length} command references.`,
);
