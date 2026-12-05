import type { CommandOutcome, ForgejoClient } from "@wyattjoh/forgejo";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import { evaluateCi, type CiCheck, type CiEvaluation, type CiResult } from "./ci";
import { array, failure, field, get, repoPath, selector } from "./explore";

export const watchPrName = "watch_pr";
const command = "watch pr";
export const watchPrSchema = z
  .object({
    repo: selector,
    pr: z.number().int().positive().describe("Pull request number"),
    failFast: z
      .boolean()
      .default(false)
      .describe("End the watch on the first failing check instead of waiting for all"),
    timeoutMinutes: z
      .number()
      .int()
      .min(1)
      .max(120)
      .default(30)
      .describe("Minutes to wait before the watch ends with a timeout outcome"),
    requiredOnly: z
      .boolean()
      .default(false)
      .describe("Consider only the base branch's required status checks"),
  })
  .strict();
export type WatchInput = z.output<typeof watchPrSchema>;
/** What a watch task stores: its inputs plus the head commit pinned at call time. */
export type WatchPayload = WatchInput & { sha: string };
export type WatchTimes = { createdAt: number; deadline: number; now: number };
export type Observation = { error: CommandOutcome } | { sha: string; evaluation: CiEvaluation };

export const watchPrDescription =
  "Watch a pull request's CI on its current head commit. Answers as an MCP task that completes when every considered status check has finished (all statuses, or only the base branch's required contexts with requiredOnly; with failFast, on the first failure or error), or directly when CI has already finished. A red CI is a normal result with outcome failure. requiredOnly with nothing required succeeds at once. A push to the pull request ends the watch as superseded, no status within min(10, timeoutMinutes) minutes as no_checks, and the deadline as timeout";

/** Reads the pull request and the pinned commit's combined status once, then evaluates it. */
export async function observeWatch(
  client: ForgejoClient,
  input: WatchInput,
  pinned: string | undefined,
  times: WatchTimes,
): Promise<Observation> {
  const pull = await get(client, command, `${repoPath(input.repo)}/pulls/${input.pr}`);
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
  const required = input.requiredOnly ? await requiredContexts(client, input, pull.body) : [];
  if (!Array.isArray(required)) return { error: required };
  const combined = await get(
    client,
    command,
    `${repoPath(input.repo)}/commits/${encodeURIComponent(sha)}/status?limit=100`,
  );
  if (combined.outcome.status === "error") return { error: combined.outcome };
  return {
    sha,
    evaluation: evaluateCi({
      statuses: array(field(combined.body, "statuses")).map(check),
      required,
      failFast: input.failFast,
      requiredOnly: input.requiredOnly,
      pinnedSha: sha,
      headSha,
      ...times,
    }),
  };
}

/** The timeout a watch ends with when no reading of its commit succeeded by the deadline. */
export function unobservedTimeout(payload: WatchPayload): CiResult {
  return {
    outcome: "timeout",
    sha: payload.sha,
    failFast: payload.failFast,
    requiredOnly: payload.requiredOnly,
    required: [],
    checks: [],
    failed: [],
    pending: [],
  };
}

/**
 * The base branch's required status contexts, read from the branch so any repository reader
 * gets the protection rule Forgejo itself applies (the branch_protections API needs admin).
 */
async function requiredContexts(
  client: ForgejoClient,
  input: WatchInput,
  pull: unknown,
): Promise<string[] | CommandOutcome> {
  const base = field(field(pull, "base"), "ref");
  if (typeof base !== "string" || !base) return [];
  const branch = await get(
    client,
    command,
    `${repoPath(input.repo)}/branches/${base.split("/").map(encodeURIComponent).join("/")}`,
  );
  if (branch.outcome.status === "error") return branch.outcome;
  if (field(branch.body, "enable_status_check") !== true) return [];
  return array(field(branch.body, "status_check_contexts")).filter(
    (context): context is string => typeof context === "string" && context !== "",
  );
}

/** A finished watch, CI failure included, is a successful tool call. */
export function watchResult(result: CiResult): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
    structuredContent: result,
    isError: false,
  };
}
export function watchError(outcome: CommandOutcome): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(outcome) }],
    structuredContent: outcome,
    isError: true,
  };
}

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
