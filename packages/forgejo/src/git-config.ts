import { Effect } from "effect";
import type { ProcessRunner } from "./adapters";
import { commandIO } from "./effect-read";

/**
 * A best-effort adapter for path-scoped user Git credential configuration.
 */
export type GitCredentialConfigurator = {
  configure(url: string): Promise<void>;
};

/**
 * Creates the idempotent global Git configuration adapter for one Deployment URL.
 *
 * @param process Injectable process executor.
 * @returns A configurator that never receives API tokens.
 */
export function createGitCredentialConfigurator(process: ProcessRunner): GitCredentialConfigurator {
  return { configure: (url) => Effect.runPromise(configureGit(process, url)) };
}

const configureGit = Effect.fn("git.configureCredentials")(function* (
  process: ProcessRunner,
  url: string,
) {
  yield* runGit(process, ["config", "--global", `credential.${url}.helper`, "osxkeychain"]);
  yield* runGit(process, ["config", "--global", `credential.${url}.useHttpPath`, "true"]);
});

const runGit = Effect.fnUntraced(function* (process: ProcessRunner, args: string[]) {
  const result = yield* commandIO(() =>
    process.run(["git", ...args], {
      cwd: "/",
      timeout_ms: 10_000,
      stdin: undefined,
      environment: undefined,
    }),
  );
  if (result.exit_code !== 0) return yield* Effect.fail(new Error("git.config_failed"));
});
