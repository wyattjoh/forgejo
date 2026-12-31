import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { ForgejoEvent } from "./event-log";

export const webhookPath = "/webhooks/forgejo";
/** A run carries the whole payload of the event that triggered it, so allow more than /mcp does. */
export const webhookBodyLimit = 8 * 1024 * 1024;

/** Every status Forgejo reports a workflow run webhook for. */
export const runStatuses = [
  "waiting",
  "blocked",
  "running",
  "success",
  "failure",
  "cancelled",
  "skipped",
] as const;
export const finishedStatuses = ["success", "failure", "cancelled", "skipped"] as const;

const repository = z.object({ id: z.number().int(), full_name: z.string() });
const runDelivery = z.object({
  action: z.string(),
  run: z.object({
    id: z.number().int(),
    index_in_repo: z.number().int(),
    title: z.string(),
    workflow_id: z.string(),
    repository,
    prettyref: z.string(),
    commit_sha: z.string(),
    event: z.string(),
    trigger_event: z.string(),
    event_payload: z.string().nullish(),
    status: z.enum(runStatuses),
    updated: z.string().nullish(),
    html_url: z.string(),
  }),
});
const branch = z.object({ ref: z.string(), sha: z.string() });
const pullDelivery = z.object({
  action: z.string(),
  number: z.number().int(),
  pull_request: z.object({
    title: z.string(),
    html_url: z.string(),
    merged: z.boolean(),
    merge_commit_sha: z.string().nullish(),
    closed_at: z.string().nullish(),
    head: branch,
    base: branch,
  }),
  repository,
});
const person = z.object({ login: z.string() }).nullish();
/** How a review's `type` in the payload reads to subscribers. */
const reviewStates = {
  pull_request_review_approved: "approved",
  pull_request_review_rejected: "changes_requested",
  pull_request_review_comment: "commented",
} as const;
export const reviewStateNames = ["approved", "changes_requested", "commented"] as const;
const reviewDelivery = z.object({
  number: z.number().int(),
  pull_request: z.object({ title: z.string(), html_url: z.string(), head: branch }),
  review: z.object({
    type: z.enum([
      "pull_request_review_approved",
      "pull_request_review_rejected",
      "pull_request_review_comment",
    ]),
    content: z.string(),
  }),
  repository,
  sender: person,
});
const commentDelivery = z.object({
  issue: z.object({ number: z.number().int(), title: z.string() }),
  comment: z.object({
    id: z.number().int(),
    html_url: z.string(),
    body: z.string(),
    created_at: z.string().nullish(),
    user: person,
  }),
  repository,
});
/** The `X-Forgejo-Event` names of a submitted review; plain comments arrive as issue_comment. */
const reviewEvents = ["pull_request_approved", "pull_request_rejected", "pull_request_comment"];
/** The part of a run's triggering payload that names its pull request. */
const triggeringPull = z.object({
  number: z.number().int(),
  pull_request: z.object({ head: z.object({ sha: z.string() }) }),
});

/** Checks `X-Forgejo-Signature`: the hex HMAC-SHA256 of the exact body under the webhook secret. */
export function validSignature(
  secret: string,
  body: Uint8Array,
  signature: string | null,
): boolean {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  return timingSafeEqual(
    createHmac("sha256", secret).update(body).digest(),
    Buffer.from(signature, "hex"),
  );
}

/**
 * Reduces a verified delivery to the event subscribers see.
 *
 * @param name The `X-Forgejo-Event` header.
 * @param body The signed JSON body.
 * @returns The event, or undefined for deliveries no event type covers, such as test deliveries.
 *   Throws when a covered delivery does not have Forgejo's shape.
 */
export function parseDelivery(name: string | null, body: Uint8Array): ForgejoEvent | undefined {
  // The older action_run_* events also report cancelled and skipped runs as failures.
  const reduce = name?.startsWith("workflow_run_")
    ? runEvent
    : name === "pull_request"
      ? closedEvent
      : name === "issue_comment"
        ? commentEvent
        : name && reviewEvents.includes(name)
          ? reviewEvent
          : undefined;
  if (!reduce) return undefined;
  const json: unknown = JSON.parse(new TextDecoder().decode(body));
  return reduce(createHash("sha256").update(body).digest("base64url"), json);
}

function runEvent(id: string, json: unknown): ForgejoEvent {
  const { action, run } = runDelivery.parse(json);
  const pull = pullOf(run);
  const sha = pull?.sha ?? run.commit_sha;
  return {
    id,
    kind: "workflow_run",
    repoId: run.repository.id,
    pr: pull?.number ?? null,
    sha,
    workflow: run.workflow_id,
    status: run.status,
    occurredAt: instant(run.updated),
    data: {
      repo: run.repository.full_name,
      pr: pull?.number ?? null,
      run_id: run.id,
      run_number: run.index_in_repo,
      workflow: run.workflow_id,
      title: title(run.title),
      status: run.status,
      action,
      trigger: run.trigger_event || run.event,
      ref: run.prettyref,
      sha,
      url: run.html_url,
    },
  };
}

/**
 * The pull request that triggered a run. A pull_request_target run executes on the base branch, so
 * its ref and commit do not name the pull request; the triggering payload always does.
 */
function pullOf(
  run: z.output<typeof runDelivery>["run"],
): { number: number; sha?: string } | undefined {
  if (run.event === "pull_request" && run.event_payload) {
    try {
      const { number, pull_request } = triggeringPull.parse(JSON.parse(run.event_payload));
      return { number, sha: pull_request.head.sha };
    } catch {
      // Fall back to the ref.
    }
  }
  const ref = run.prettyref.match(/^#(\d+)$/);
  return ref ? { number: Number(ref[1]) } : undefined;
}

function closedEvent(id: string, json: unknown): ForgejoEvent | undefined {
  if ((json as { action?: unknown } | null)?.action !== "closed") return undefined;
  const { number, pull_request: pull, repository } = pullDelivery.parse(json);
  return {
    id,
    kind: "pull_request_closed",
    repoId: repository.id,
    pr: number,
    sha: pull.head.sha,
    workflow: null,
    status: null,
    occurredAt: instant(pull.closed_at),
    data: {
      repo: repository.full_name,
      pr: number,
      title: title(pull.title),
      merged: pull.merged,
      merge_commit_sha: pull.merged ? (pull.merge_commit_sha ?? null) : null,
      head: pull.head.ref,
      base: pull.base.ref,
      sha: pull.head.sha,
      url: pull.html_url,
    },
  };
}

function reviewEvent(id: string, json: unknown): ForgejoEvent {
  const { number, pull_request: pull, review, repository, sender } = reviewDelivery.parse(json);
  return {
    id,
    kind: "pull_request_review",
    repoId: repository.id,
    pr: number,
    sha: pull.head.sha,
    workflow: null,
    status: null,
    // The payload does not say when the review was submitted.
    occurredAt: instant(undefined),
    data: {
      repo: repository.full_name,
      pr: number,
      title: title(pull.title),
      state: reviewStates[review.type],
      author: sender?.login ?? null,
      ...excerpt(review.content),
      sha: pull.head.sha,
      url: pull.html_url,
    },
  };
}

/** A comment added to a pull request, including a reply in a review thread. */
function commentEvent(id: string, json: unknown): ForgejoEvent | undefined {
  const { action, is_pull } = (json ?? {}) as { action?: unknown; is_pull?: unknown };
  if (action !== "created" || is_pull !== true) return undefined;
  const { issue, comment, repository } = commentDelivery.parse(json);
  return {
    id,
    kind: "pull_request_comment",
    repoId: repository.id,
    pr: issue.number,
    sha: null,
    workflow: null,
    status: null,
    occurredAt: instant(comment.created_at),
    data: {
      repo: repository.full_name,
      pr: issue.number,
      title: title(issue.title),
      comment_id: comment.id,
      author: comment.user?.login ?? null,
      ...excerpt(comment.body),
      url: comment.html_url,
    },
  };
}

const bodyLimit = 2_000;
const excerpt = (body: string) => ({
  body: body.slice(0, bodyLimit),
  body_truncated: body.length > bodyLimit,
});
/** Titles are written by contributors; keep them short in what reaches an agent. */
const title = (value: string) => value.slice(0, 200);
function instant(value: string | null | undefined): string {
  const time = value ? Date.parse(value) : Number.NaN;
  return new Date(time > 0 ? time : Date.now()).toISOString();
}
