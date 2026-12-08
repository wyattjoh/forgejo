import type { CommandOutcome, ForgejoClient } from "@wyattjoh/forgejo";
import { Effect } from "effect";
import type { z } from "zod";
import { authored as a } from "@wyattjoh/forgejo/internal/authored-input";
import { evaluateCi, type CiCheck, type CiEvaluation, type CiResult, type CiSnapshot } from "./ci";
import { array, failure, field, getEffect, repoPath, selector } from "./explore";

export const watchPrName = "watch_pr";
const command = "watch pr";
export const watchPrSchema = a.object({
  repo: selector,
  pr: a.number({ integer: true, positive: true }).describe("Pull request number"),
  failFast: a
    .boolean()
    .default(false)
    .describe("End the watch on the first failing check instead of waiting for all"),
  timeoutMinutes: a
    .number({ integer: true, min: 1, max: 120 })
    .default(30)
    .describe("Minutes to wait before the watch ends with a timeout outcome"),
  requiredOnly: a
    .boolean()
    .default(false)
    .describe("Consider only the base branch's required status checks"),
});
export type WatchInput = z.output<typeof watchPrSchema>;
/** What a watch task stores: its inputs plus the head commit pinned at call time. */
export type WatchPayload = WatchInput & { sha: string; last?: CiSnapshot };
export type WatchTimes = { createdAt: number; deadline: number; now: number };
export type Observation = { error: CommandOutcome } | { sha: string; evaluation: CiEvaluation };

export const watchPrDescription =
  "Watch a pull request's CI on its current head commit. Answers as an MCP task that completes when every considered status check has finished (all statuses, or only the base branch's required contexts with requiredOnly; with failFast, on the first failure or error), or directly when CI has already finished. A red CI is a normal result with outcome failure. requiredOnly with nothing required succeeds at once. A push to the pull request ends the watch as superseded, no status within min(10, timeoutMinutes) minutes as no_checks, and the deadline as timeout";

/**
 * Reads the pull request and the pinned commit's combined status once, then evaluates it.
 *
 * Custom clients can return JavaScript objects whose field reads or coercions throw.
 * Treat those projection defects as failed observations without recovering interruptions.
 */
export const observeWatch = Effect.fn("watch.observe")(function* (
  client: ForgejoClient,
  input: WatchInput,
  pinned: string | undefined,
  times: WatchTimes,
): Effect.fn.Return<Observation, unknown> {
  const repo = yield* Effect.try(() => repoPath(input.repo));
  const pull = yield* getEffect(client, command, `${repo}/pulls/${input.pr}`);
  if (pull.outcome.status === "error") return { error: pull.outcome };
  const headSha = field(field(pull.body, "head"), "sha");
  if (typeof headSha !== "string" || !headSha)
    return {
      error: failure(
        command,
        pull.outcome,
        "pull_request.no_head",
        "Pull request has no head commit",
        {
          pr: input.pr,
        },
      ),
    };
  const sha = pinned ?? headSha;
  const required = input.requiredOnly ? yield* requiredContexts(client, repo, pull.body) : [];
  if (!Array.isArray(required) && required !== "all") return { error: required };
  const encodedSha = yield* Effect.try(() => encodeURIComponent(sha));
  const statuses = yield* combinedStatuses(client, repo, encodedSha);
  if (!Array.isArray(statuses)) return { error: statuses };
  // Forgejo holds a merge on every status when checks are enforced without listed contexts.
  const everyStatus = required === "all";
  const evaluation = evaluateCi({
    statuses: statuses.map(check),
    required: everyStatus ? [] : required,
    failFast: input.failFast,
    requiredOnly: input.requiredOnly && !everyStatus,
    pinnedSha: sha,
    headSha,
    ...times,
  });
  // The result echoes the caller's flag, whatever the evaluator was told.
  const echo = <T extends { requiredOnly: boolean }>(value: T): T => ({
    ...value,
    requiredOnly: input.requiredOnly,
  });
  return {
    sha,
    evaluation: evaluation.terminal
      ? { ...evaluation, result: echo(evaluation.result) }
      : { ...evaluation, snapshot: echo(evaluation.snapshot) },
  };
}, Effect.catchDefect(Effect.fail));

/** Forgejo caps a page at its own maximum (50 by default), so ask for that and follow the pages. */
const statusPageSize = 50;
const maxStatusPages = 20;

/**
 * Collect pages until one is shorter than the first (the server may cap pages below the
 * requested size) or adds no new context.
 */
export function collectStatuses<T, E>(
  fetchPage: (page: number) => Promise<T[] | E>,
  maxPages = maxStatusPages,
): Promise<T[] | E> {
  return Effect.runPromise(
    collectStatusPages(
      (page) => Effect.tryPromise({ try: () => fetchPage(page), catch: (error) => error }),
      maxPages,
    ),
  );
}

const collectStatusPages = Effect.fnUntraced(function* <T, E>(
  fetchPage: (page: number) => Effect.Effect<T[] | E, unknown>,
  maxPages = maxStatusPages,
) {
  const byContext = new Map<unknown, T>();
  let pageSize = 0;
  for (let page = 1; page <= maxPages; page++) {
    const statuses = yield* fetchPage(page);
    if (!Array.isArray(statuses)) return statuses;
    const before = byContext.size;
    for (const status of statuses)
      if (!byContext.has(field(status, "context"))) byContext.set(field(status, "context"), status);
    if (page === 1) pageSize = statuses.length;
    if (statuses.length < pageSize || byContext.size === before) break;
  }
  return [...byContext.values()];
});

/** Every status of the commit, paged until a short page or a page that adds no new context. */
const combinedStatuses = (client: ForgejoClient, repo: string, encodedSha: string) =>
  collectStatusPages((page) =>
    getEffect(
      client,
      command,
      `${repo}/commits/${encodedSha}/status?page=${page}&limit=${statusPageSize}`,
    ).pipe(
      Effect.map((combined) =>
        combined.outcome.status === "error"
          ? combined.outcome
          : array(field(combined.body, "statuses")),
      ),
    ),
  );

/** The timeout a watch ends with when no reading succeeded at the deadline: the last seen checks. */
export function unobservedTimeout(payload: WatchPayload): CiResult {
  return {
    outcome: "timeout",
    ...(payload.last ?? {
      sha: payload.sha,
      failFast: payload.failFast,
      requiredOnly: payload.requiredOnly,
      required: [],
      checks: [],
      failed: [],
      pending: [],
    }),
  };
}

/**
 * The base branch's required status contexts, read from the branch so any repository reader
 * gets the protection rule Forgejo itself applies (the branch_protections API needs admin).
 * "all" means checks are enforced with no listed contexts, which Forgejo reads as every status.
 */
const requiredContexts = Effect.fnUntraced(function* (
  client: ForgejoClient,
  repo: string,
  pull: unknown,
): Effect.fn.Return<string[] | "all" | CommandOutcome, unknown> {
  const base = field(field(pull, "base"), "ref");
  if (typeof base !== "string" || !base) return [];
  const encodedBase = yield* Effect.try(() => base.split("/").map(encodeURIComponent).join("/"));
  const branch = yield* getEffect(client, command, `${repo}/branches/${encodedBase}`);
  if (branch.outcome.status === "error") return branch.outcome;
  if (field(branch.body, "enable_status_check") !== true) return [];
  const contexts = array(field(branch.body, "status_check_contexts")).filter(
    (context): context is string => typeof context === "string" && context !== "",
  );
  return contexts.length ? contexts : "all";
});

/** Forgejo's CommitStatus names its state `status`; empty strings read as absent. */
function check(value: unknown): CiCheck {
  const text = (key: string) => {
    const item = field(value, key);
    return typeof item === "string" && item ? item : null;
  };
  return {
    context: text("context") ?? "",
    state: text("status") ?? text("state") ?? "pending",
    description: text("description"),
    target_url: text("target_url"),
  };
}
