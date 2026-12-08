import { Effect } from "effect";
import type { FileSystem } from "./adapters";
import { readIO } from "./effect-read";

/**
 * A local committed workflow file.
 */
export type WorkflowFile = { name: string; path: string; content: string };
/**
 * Local filesystem boundary used for workflow inspection.
 */
export type WorkflowGateway = {
  list(cwd: string): Promise<WorkflowFile[]>;
  get(cwd: string, name: string): Promise<WorkflowFile>;
};

/**
 * Creates the local workflow inspection gateway.
 *
 * @param filesystem Injected local filesystem seam.
 * @returns Workflow files from the supported Forgejo and GitHub directories.
 */
export function createWorkflowGateway(filesystem: FileSystem): WorkflowGateway {
  return {
    list: (cwd) => Effect.runPromise(listWorkflows(filesystem, cwd)),
    get: (cwd, name) => Effect.runPromise(getWorkflow(filesystem, cwd, name)),
  };
}

const listWorkflows = Effect.fn("workflow.listFiles")(function* (
  filesystem: FileSystem,
  cwd: string,
) {
  if (!filesystem.list) return yield* Effect.fail(new Error("workflow.list_unavailable"));
  const names = yield* Effect.forEach(
    [".forgejo/workflows", ".github/workflows"],
    (directory) =>
      readIO(() => filesystem.list!(join(cwd, directory))).pipe(
        Effect.map((files) => files.filter(workflowName).map((name) => join(directory, name))),
        Effect.catchDefect(Effect.fail),
        Effect.catch(() => Effect.succeed([])),
      ),
    { concurrency: "unbounded" },
  );
  return yield* Effect.forEach(
    names.flat(),
    (path) =>
      readIO(() => filesystem.read(join(cwd, path))).pipe(
        Effect.map((bytes) => ({ name: path.split("/").at(-1)!, path, content: decode(bytes) })),
      ),
    { concurrency: "unbounded" },
  );
});

const getWorkflow = Effect.fn("workflow.getFile")(function* (
  filesystem: FileSystem,
  cwd: string,
  name: string,
) {
  if (!workflowName(name)) return yield* Effect.fail(new Error("workflow.invalid"));
  const files = yield* listWorkflows(filesystem, cwd);
  const found = files.find((item) => item.name === name);
  if (!found) return yield* Effect.fail(new Error("workflow.not_found"));
  return found;
});
function workflowName(value: string): boolean {
  return /\.(?:ya?ml)$/i.test(value) && !value.includes("/") && !value.includes("\\");
}
function join(left: string, right: string): string {
  return `${left.replace(/\/$/, "")}/${right}`;
}
function decode(value: Uint8Array): string {
  return new TextDecoder().decode(value);
}
