import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { connectForgejo, ForgejoClient } from "@wyattjoh/forgejo";
import {
  EventsError,
  EventsExtension,
  type CheckContext,
  type EventResult,
} from "@modelcontextprotocol/server/ext/events";
import { z } from "zod";
import { AuthFailure, type AuthenticatedUser } from "./auth";
import type { EventFilter, EventLog, ForgejoEventKind, StoredEvent } from "./event-log";
import { field, get, repoPath, selector } from "./explore";
import { connectCached } from "./swagger-cache";
import { observeWatch } from "./watch";
import {
  finishedStatuses,
  parseDelivery,
  reviewStateNames,
  runStatuses,
  validSignature,
} from "./webhook";

const minute = 60_000;
/** How long a successful access check is trusted; also bounds delivery after access is revoked. */
const accessTtlMs = minute;
/**
 * Forgejo writes a run's commit statuses just after it sends the run's webhook, so a summary that
 * still sees pending checks is retried for this long before waiting for the next finished run.
 */
const statusLagMs = 30_000;
const nextPollMs = 10_000;
const runsProbe = "/actions/runs?limit=1";
const defaultMaxEvents = 100;

/** The caller behind an events request, available to every callback the request starts. */
export type Subscriber = {
  user: AuthenticatedUser;
  /** Authenticates the original request again; fails once its access token has expired. */
  refresh(): Promise<AuthenticatedUser>;
  /** Ends the request's stream, leaving the client free to reconnect from its cursor. */
  close(): void;
};
export type ForgejoEventsOptions = {
  forgejoHost: string;
  /** The secret configured on the Forgejo webhook. */
  webhookSecret: string;
  log: EventLog;
  connect?: typeof connectForgejo;
  /** Time between two reads of the log for an open stream. */
  checkIntervalMs?: number;
};

const pr = z.number().int().positive();
const nullableText = z.string().nullable();
const runArguments = z
  .object({
    repo: selector,
    pr: pr.optional().describe("Only runs triggered by this pull request"),
    workflow: z.string().min(1).optional().describe("Only this workflow file, such as ci.yml"),
    statuses: z
      .array(z.enum(runStatuses))
      .min(1)
      .default([...finishedStatuses])
      .describe("Statuses to report; defaults to the finished ones"),
  })
  .strict();
const runPayload = z.object({
  repo: z.string(),
  pr: z.number().int().nullable(),
  run_id: z.number().int(),
  run_number: z.number().int(),
  workflow: z.string(),
  title: z.string(),
  status: z.enum(runStatuses),
  action: z.string(),
  trigger: z.string(),
  ref: z.string(),
  sha: z.string(),
  url: z.string(),
});
const pullsArguments = z
  .object({ repo: selector, pr: pr.optional().describe("Only this pull request") })
  .strict();
const closedPayload = z.object({
  repo: z.string(),
  pr: z.number().int(),
  title: z.string(),
  merged: z.boolean(),
  merge_commit_sha: nullableText,
  head: z.string(),
  base: z.string(),
  sha: z.string(),
  url: z.string(),
});
const reviewPayload = z.object({
  repo: z.string(),
  pr: z.number().int(),
  title: z.string(),
  state: z.enum(reviewStateNames),
  author: nullableText,
  body: z.string(),
  body_truncated: z.boolean(),
  sha: z.string(),
  url: z.string(),
});
const commentPayload = z.object({
  repo: z.string(),
  pr: z.number().int(),
  title: z.string(),
  comment_id: z.number().int(),
  author: nullableText,
  body: z.string(),
  body_truncated: z.boolean(),
  url: z.string(),
});
const checksArguments = z
  .object({ repo: selector, pr: pr.describe("Pull request number") })
  .strict();
const checksPayload = z.object({
  repo: z.string(),
  pr: z.number().int(),
  sha: z.string(),
  outcome: z.enum(["success", "failure"]),
  total: z.number().int(),
  failed: z.array(z.string()),
});

/** What each stored kind is called in `pull_request.activity`. */
const activityTypes = {
  workflow_run: "workflow_run",
  pull_request_closed: "closed",
  pull_request_review: "review",
  pull_request_comment: "comment",
} as const satisfies Record<ForgejoEventKind, string>;
const activityPayload = z.discriminatedUnion("type", [
  runPayload.extend({ type: z.literal("workflow_run") }),
  closedPayload.extend({ type: z.literal("closed") }),
  reviewPayload.extend({ type: z.literal("review") }),
  commentPayload.extend({ type: z.literal("comment") }),
]);

const pullsProbe = (number: number | undefined) =>
  number ? `/pulls/${number}` : "/pulls?state=all&limit=1";
const delivered = <P>(event: StoredEvent, data: P) => ({
  eventId: event.id,
  timestamp: event.occurredAt,
  data,
});

/**
 * Turns Forgejo webhooks into MCP events (SEP-3415). Deliveries are verified and appended to a
 * durable log; poll and push subscriptions read that log from their cursor, after checking the
 * repository with the subscriber's own Forgejo token.
 */
export class ForgejoEvents {
  readonly extension: EventsExtension;
  private readonly subscribers = new AsyncLocalStorage<Subscriber>();
  private readonly stopping = new AbortController();
  private readonly access = new Map<string, { repoId: number; expiresAt: number }>();
  private readonly connect: typeof connectForgejo;

  constructor(private readonly options: ForgejoEventsOptions) {
    this.connect = options.connect ?? connectCached;
    this.extension = new EventsExtension({
      getPrincipal: () => {
        const user = this.subscribers.getStore()?.user;
        return user ? `${user.identity.id}:${user.clientId}` : null;
      },
      checkIntervalMs: options.checkIntervalMs ?? 2_000,
      defaultNextPollMs: nextPollMs,
      onerror: (error) => console.error(`MCP events: ${error.message}`),
    });
    this.extension.registerEvent("workflow_run.status_changed", {
      description:
        "A Forgejo Actions workflow run changed status: by default, it finished as success, failure, cancelled or skipped. Sent once per workflow run",
      inputSchema: runArguments,
      payloadSchema: runPayload,
      check: async (ctx, args, cursor) =>
        this.replay(ctx, cursor, {
          kinds: ["workflow_run"],
          repoId: await this.authorize(ctx, args.repo, runsProbe),
          pr: args.pr,
          workflow: args.workflow,
          statuses: args.statuses,
        }),
    });
    this.extension.registerEvent("pull_request.checks_completed", {
      description:
        "Every status check on a pull request's current head commit has finished, with the overall outcome. Evaluated whenever a Forgejo Actions run for that commit finishes, and sent again after a re-run or a new push",
      inputSchema: checksArguments,
      payloadSchema: checksPayload,
      check: (ctx, args, cursor) => this.checksCompleted(ctx, args, cursor),
    });
    this.extension.registerEvent("pull_request.closed", {
      description: "A pull request was closed, either merged or without merging",
      inputSchema: pullsArguments,
      payloadSchema: closedPayload,
      check: async (ctx, args, cursor) =>
        this.replay(ctx, cursor, {
          kinds: ["pull_request_closed"],
          repoId: await this.authorize(ctx, args.repo, pullsProbe(args.pr)),
          pr: args.pr,
        }),
    });
    this.extension.registerEvent("pull_request.review_submitted", {
      description:
        "A review was submitted on a pull request: approved, changes requested, or commented, which includes comments on the diff",
      inputSchema: pullsArguments,
      payloadSchema: reviewPayload,
      check: async (ctx, args, cursor) =>
        this.replay(ctx, cursor, {
          kinds: ["pull_request_review"],
          repoId: await this.authorize(ctx, args.repo, pullsProbe(args.pr)),
          pr: args.pr,
        }),
    });
    this.extension.registerEvent("pull_request.activity", {
      description:
        "Anything to react to on one pull request, told apart by `type`: a CI workflow run finished (workflow_run), a review was submitted (review), a comment was added (comment), or it was merged or closed (closed)",
      inputSchema: checksArguments,
      payloadSchema: activityPayload,
      check: (ctx, args, cursor) => this.activity(ctx, args, cursor),
    });
  }

  /** Runs an events request so its callbacks, including later stream reads, know their caller. */
  serve<T>(subscriber: Subscriber, request: () => T): T {
    return this.subscribers.run(subscriber, request);
  }
  /** Aborts when the server shuts down, so open streams do not hold it up. */
  get signal(): AbortSignal {
    return this.stopping.signal;
  }
  close(): void {
    this.stopping.abort();
  }

  /** Verifies and stores one webhook delivery from Forgejo. */
  receive(headers: Headers, body: Uint8Array): Response {
    if (!validSignature(this.options.webhookSecret, body, headers.get("x-forgejo-signature")))
      return new Response("Invalid signature", { status: 401 });
    let event;
    try {
      event = parseDelivery(headers.get("x-forgejo-event"), body);
    } catch {
      return new Response("Unrecognized payload", { status: 422 });
    }
    if (event) this.options.log.append(event);
    return new Response(null, { status: 204 });
  }

  private replay<P>(
    ctx: CheckContext,
    cursor: string | null,
    filter: Omit<EventFilter, "after" | "limit">,
  ): EventResult<P> {
    const { page, ...position } = this.page(ctx, cursor, filter);
    return { ...position, events: page.map((event) => delivered(event, event.data as P)) };
  }

  /** The next stored events matching `filter`, and where the subscription continues after them. */
  private page(
    ctx: CheckContext,
    cursor: string | null,
    filter: Omit<EventFilter, "after" | "limit">,
  ) {
    const { log } = this.options;
    const { after, head, truncated } = log.locate(cursor);
    const max = ctx.maxEvents ?? defaultMaxEvents;
    const found = cursor === null ? [] : log.read({ ...filter, after, limit: max + 1 });
    const page = found.slice(0, max);
    const hasMore = found.length > max;
    return {
      page,
      cursor: log.cursor(hasMore ? page.at(-1)!.seq : head),
      truncated,
      hasMore,
      nextPollMs,
    };
  }

  /** Everything stored about one pull request, in the order it arrived. */
  private async activity(
    ctx: CheckContext,
    args: z.output<typeof checksArguments>,
    cursor: string | null,
  ): Promise<EventResult<z.input<typeof activityPayload>>> {
    const repoId = await this.authorize(ctx, args.repo, pullsProbe(args.pr));
    const { page, ...position } = this.page(ctx, cursor, {
      kinds: [
        "pull_request_closed",
        "pull_request_review",
        "pull_request_comment",
        ...((await this.readsRuns(ctx, args.repo)) ? (["workflow_run"] as const) : []),
      ],
      repoId,
      pr: args.pr,
      unattributed: true,
      statuses: finishedStatuses,
    });
    // A run of a push to the pull request's branch does not name it, but shares its head commit.
    const head = page.some((event) => event.pr === null)
      ? await this.headCommit(ctx, args)
      : undefined;
    return {
      ...position,
      events: page
        .filter((event) => event.pr !== null || event.sha === head)
        .map((event) =>
          delivered(event, {
            ...event.data,
            type: activityTypes[event.kind],
            pr: args.pr,
          } as z.input<typeof activityPayload>),
        ),
    };
  }

  private async headCommit(
    ctx: CheckContext,
    { repo, pr }: z.output<typeof checksArguments>,
  ): Promise<string> {
    const pull = await this.readable(await this.client(ctx), `${repoPath(repo)}${pullsProbe(pr)}`);
    const sha = field(field(pull, "head"), "sha");
    if (typeof sha !== "string") throw new Error("Forgejo did not name the head commit");
    return sha;
  }

  /**
   * Whether the subscriber can read workflow runs. A repository can have Actions turned off, or
   * keep them from someone who can read its pull requests, which leaves the other activity.
   */
  private async readsRuns(ctx: CheckContext, repo: string): Promise<boolean> {
    const key = JSON.stringify([ctx.principal, repo.toLowerCase(), "no-runs"]);
    const now = Date.now();
    const denied = this.access.get(key);
    if (denied && denied.expiresAt > now) return false;
    try {
      await this.authorize(ctx, repo, runsProbe);
      return true;
    } catch (error) {
      if (!(error instanceof EventsError)) throw error;
      this.access.set(key, { repoId: 0, expiresAt: now + accessTtlMs });
      return false;
    }
  }

  /**
   * Summarizes a pull request's checks when a run for its head commit has finished. Forgejo is only
   * read when such a run arrived, and always with the subscriber's token.
   */
  private async checksCompleted(
    ctx: CheckContext,
    args: z.output<typeof checksArguments>,
    cursor: string | null,
  ): Promise<EventResult<z.input<typeof checksPayload>>> {
    const { log } = this.options;
    const repoId = await this.authorize(ctx, args.repo, pullsProbe(args.pr));
    const { after, head, truncated } = log.locate(cursor);
    const nothing = { events: [], cursor: log.cursor(head), truncated, nextPollMs };
    if (cursor === null) return nothing;
    // Runs triggered by a push to the pull request's branch report to its head commit too, so
    // keep every run that no other pull request triggered and compare commits below.
    const finished = this.finishedRuns(repoId, after).filter(
      (run) => run.pr === args.pr || run.pr === null,
    );
    if (!finished.length) return nothing;
    const now = Date.now();
    const observed = await observeWatch(
      await this.client(ctx),
      { ...args, failFast: false, requiredOnly: false, timeoutMinutes: 1 },
      undefined,
      { createdAt: now, deadline: Number.POSITIVE_INFINITY, now },
    );
    if ("error" in observed)
      throw new Error(observed.error.error?.message ?? "Could not read the pull request's checks");
    const latest = finished.filter((run) => run.sha === observed.sha).at(-1);
    if (!latest) return nothing;
    const { evaluation } = observed;
    if (!evaluation.terminal)
      return now - latest.receivedAt < statusLagMs
        ? { events: [], cursor, truncated: false, nextPollMs }
        : nothing;
    const { outcome, checks, failed } = evaluation.result;
    if (outcome !== "success" && outcome !== "failure") return nothing;
    return {
      ...nothing,
      events: [
        {
          // Runs that finish together see the same statuses, and so share one event id.
          eventId: createHash("sha256")
            .update(JSON.stringify([repoId, args.pr, observed.sha, observed.statusIds]))
            .digest("base64url"),
          timestamp: latest.occurredAt,
          data: {
            repo: String(latest.data.repo),
            pr: args.pr,
            sha: observed.sha,
            outcome,
            total: checks.length,
            failed,
          },
        },
      ],
    };
  }

  private finishedRuns(repoId: number, after: number): StoredEvent[] {
    const limit = 200;
    const runs: StoredEvent[] = [];
    for (;;) {
      const page = this.options.log.read({
        kinds: ["workflow_run"],
        repoId,
        after: runs.at(-1)?.seq ?? after,
        statuses: finishedStatuses,
        limit,
      });
      runs.push(...page);
      if (page.length < limit) return runs;
    }
  }

  /**
   * Resolves the repository's id once the subscriber can read it and `probe`, the part of it the
   * event type reports on. Matching on the id keeps a renamed or recreated repository apart.
   */
  private async authorize(ctx: CheckContext, repo: string, probe: string): Promise<number> {
    const key = JSON.stringify([ctx.principal, repo.toLowerCase(), probe]);
    const now = Date.now();
    const known = this.access.get(key);
    if (known && known.expiresAt > now) return known.repoId;
    for (const [stale, { expiresAt }] of this.access)
      if (expiresAt <= now) this.access.delete(stale);
    const client = await this.client(ctx);
    const repoId = field(await this.readable(client, repoPath(repo)), "id");
    if (typeof repoId !== "number") throw new Error("Forgejo did not identify the repository");
    await this.readable(client, `${repoPath(repo)}${probe}`);
    this.access.set(key, { repoId, expiresAt: now + accessTtlMs });
    return repoId;
  }

  private async readable(client: ForgejoClient, endpoint: string): Promise<unknown> {
    const { outcome, body } = await get(client, "events", endpoint);
    if (outcome.status !== "error") return body;
    const status = outcome.error?.details.status;
    if (status === 403 || status === 404)
      throw new EventsError("forbidden", "Not found, or not readable by the signed-in user");
    throw new Error(outcome.error?.message ?? "Forgejo request failed");
  }

  /** A Forgejo client holding the subscriber's current token, re-authenticated for long streams. */
  private async client(ctx: CheckContext): Promise<ForgejoClient> {
    const subscriber = this.subscribers.getStore();
    if (!subscriber) throw new EventsError("forbidden", "Events need a signed-in user");
    let user;
    try {
      user = await subscriber.refresh();
    } catch (error) {
      const kind = error instanceof AuthFailure ? error.kind : undefined;
      if (kind === "forbidden") throw new EventsError("forbidden", "Access revoked");
      // An expired token ends the stream, not the subscription: the client signs in and resumes.
      if (kind === "invalid_token" || kind === "unauthenticated" || kind === "insufficient_scope")
        subscriber.close();
      throw new Error("Could not refresh the Forgejo authorization");
    }
    const client = await this.connect({
      host: this.options.forgejoHost,
      token: user.forgejoToken,
      signal: ctx.signal,
    });
    if (client.profile.identity?.id !== subscriber.user.identity.id)
      throw new EventsError("forbidden", "Forgejo identity changed");
    return client;
  }
}
