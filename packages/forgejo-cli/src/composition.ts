import type {
  Clock,
  FileSystem,
  OutputStore,
  ProcessRunner,
  Terminal,
} from "@wyattjoh/forgejo/internal/adapters";
import { createGitCredentialConfigurator } from "@wyattjoh/forgejo/internal/git-config";
import {
  createHostContractCacheStore,
  forgejoCacheRoot,
} from "@wyattjoh/forgejo/internal/host-contract-cache";
import { createHostConfigStore, forgejoConfigRoot } from "./host-config-store";
import { createHttpHostInspector } from "@wyattjoh/forgejo/internal/host-inspector";
import { HostSession, type HostCredentialStore } from "@wyattjoh/forgejo/internal/host-session";
import { guardWrites, type FetchAdapter } from "@wyattjoh/forgejo/internal/infrastructure";
import type { CapabilitySet } from "@wyattjoh/forgejo/internal/runtime";
import { createRepositoryGateway } from "@wyattjoh/forgejo/internal/repository-gateway";
import { createGitOperations } from "@wyattjoh/forgejo/internal/git-operations";
import { createIssuesGateway } from "@wyattjoh/forgejo/internal/issue-gateway";
import { createPullRequestsGateway } from "@wyattjoh/forgejo/internal/pull-request-gateway";
import { createActionsGateway } from "@wyattjoh/forgejo/internal/actions-gateway";
import { createRawApiGateway } from "@wyattjoh/forgejo/internal/raw-api-gateway";
import { createWorkflowGateway } from "@wyattjoh/forgejo/internal/workflow-gateway";
import { selectedOperations } from "@wyattjoh/forgejo/internal/generated/operation-types";

/** Concrete adapters needed to compose command-specific capabilities. */
export type RuntimeAdapters = {
  fetch: FetchAdapter;
  filesystem: FileSystem;
  process: ProcessRunner;
  credentials: HostCredentialStore;
  clock: Clock;
  terminal: Terminal;
  output: OutputStore;
  cancelled: () => boolean;
  environment: Record<string, string | undefined>;
  home: string;
  cwd: string;
};

/**
 * Creates a narrow capability set rather than exposing a universal service locator.
 *
 * @param adapters Concrete infrastructure dependencies.
 * @returns The runtime capabilities for supported command families.
 */
export function composeCapabilities(adapters: RuntimeAdapters): CapabilitySet {
  const configRoot = forgejoConfigRoot(adapters.environment, adapters.home);
  const cacheRoot = forgejoCacheRoot(adapters.environment, adapters.home);
  const effectWrites = adapters.environment.FORGEJO_EFFECT_WRITES === "1";
  const gatewayFetch = effectWrites
    ? guardWrites(adapters.fetch, undefined, adapters.cancelled)
    : adapters.fetch;
  return {
    clock: adapters.clock,
    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    cancelled: adapters.cancelled,
    host: new HostSession(
      createHostConfigStore(configRoot),
      adapters.credentials,
      createHttpHostInspector(adapters.fetch),
      [...selectedOperations],
      () => adapters.clock.now(),
      createHostContractCacheStore(cacheRoot),
      // The configurator names Git's `osxkeychain` helper, which only exists on macOS. Elsewhere
      // login leaves Git's credential configuration alone and reports it as not configured.
      process.platform === "darwin" ? createGitCredentialConfigurator(adapters.process) : undefined,
    ),
    gateway: { smoke: async ({ value }) => ({ echoed: value }) },
    repositories: createRepositoryGateway(gatewayFetch),
    issues: createIssuesGateway(gatewayFetch),
    pullRequests: createPullRequestsGateway(gatewayFetch),
    actions: createActionsGateway(
      gatewayFetch,
      !effectWrites && adapters.environment.FORGEJO_EFFECT_WORKFLOW_DISPATCH === "1"
        ? { signal: undefined }
        : undefined,
    ),
    rawApi: createRawApiGateway(gatewayFetch),
    workflows: createWorkflowGateway(adapters.filesystem),
    git: createGitOperations(adapters.process, adapters.filesystem, adapters.cancelled),
    output: adapters.output,
    environment: adapters.environment,
    cwd: adapters.cwd,
  };
}
