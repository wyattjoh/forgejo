import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Effect, FileSystem, Path, Stdio } from "effect";

type Swagger = {
  paths: Record<
    string,
    Record<
      string,
      {
        operationId?: string;
        parameters?: Array<{ name: string; required?: boolean; in?: string }>;
      }
    >
  >;
};
const selected = new Set([
  "repoGet",
  "repoEdit",
  "repoDelete",
  "userCurrentListRepos",
  "userListRepos",
  "orgListRepos",
  "createCurrentUserRepo",
  "createOrgRepo",
  "createFork",
  "issueListIssues",
  "issueCreateIssue",
  "issueGetIssue",
  "issueEditIssue",
  "issueDelete",
  "issueGetComments",
  "issueCreateComment",
  "issueReplaceLabels",
  "issueGetMilestonesList",
  "pinIssue",
  "unpinIssue",
  "repoListPullRequests",
  "repoCreatePullRequest",
  "repoGetPullRequest",
  "repoEditPullRequest",
  "repoDownloadPullDiffOrPatch",
  "repoCreatePullReviewRequests",
  "repoCreatePullReview",
  "repoMergePullRequest",
  "repoGetCombinedStatusByRef",
  "ListActionRuns",
  "ActionRun",
  "DeleteActionRun",
  "CancelActionRun",
  "ListActionRunJobs",
  "ListActionRunArtifacts",
  "repoGetActionRunLogs",
  "DownloadActionArtifact",
  "DispatchWorkflow",
]);
function renderSwaggerArtifacts(source: Swagger) {
  const operations = Object.entries(source.paths).flatMap(([path, methods]) =>
    Object.entries(methods).flatMap(([method, operation]) =>
      operation.operationId && selected.has(operation.operationId)
        ? [
            {
              operation_id: operation.operationId,
              method: method.toUpperCase(),
              path,
              required_parameters: (operation.parameters ?? [])
                .filter((parameter) => parameter.required)
                .map((parameter) => ({ name: parameter.name, in: parameter.in })),
            },
          ]
        : [],
    ),
  );
  const manifest = JSON.stringify({ source: "swagger.v1.json", operations }, null, 2) + "\n";
  const signatures = operations
    .map(
      (operation) =>
        `  {\n    operation_id: ${JSON.stringify(operation.operation_id)},\n    method: ${JSON.stringify(operation.method)},\n    path: ${JSON.stringify(operation.path)},\n  },`,
    )
    .join("\n");
  const types = `/** Generated bootstrap operation identifiers from the pinned Forgejo Swagger contract. */\nexport type SelectedOperationId =\n${operations.map((operation) => `  | ${JSON.stringify(operation.operation_id)}`).join("\n")};\n\n/** Generated selected operation signatures used for Host compatibility checks. */\nexport const selectedOperations = [\n${signatures}\n] as const;\n`;
  return { manifest, types };
}

const generate = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stdio = yield* Stdio.Stdio;
  const args = yield* stdio.args;
  const root = path.resolve(import.meta.dir, "..");
  const source = yield* fs.readFileString(path.resolve(root, "swagger.v1.json"));
  const { manifest, types } = renderSwaggerArtifacts(JSON.parse(source) as Swagger);
  const generated = path.resolve(root, "packages/forgejo/src/generated");
  const manifestPath = path.join(generated, "operation-manifest.json");
  const typesPath = path.join(generated, "operation-types.ts");

  if (args.includes("--check")) {
    const [existingManifest, existingTypes] = yield* Effect.all(
      [fs.readFileString(manifestPath), fs.readFileString(typesPath)],
      { concurrency: "unbounded" },
    );
    if (existingManifest !== manifest || existingTypes !== types)
      return yield* Effect.fail(
        new Error("Generated Swagger artifacts have drifted. Run bun run generate."),
      );
  } else {
    yield* fs.makeDirectory(generated, { recursive: true });
    yield* Effect.all(
      [fs.writeFileString(manifestPath, manifest), fs.writeFileString(typesPath, types)],
      { concurrency: "unbounded", discard: true },
    );
  }
});

BunRuntime.runMain(generate.pipe(Effect.provide(BunServices.layer)));
