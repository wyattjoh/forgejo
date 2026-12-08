import { Effect as Fx } from "effect";
import type { z } from "zod";
import { authored as a, repositoryFields } from "./authored-input";
import { commandIO, defineCommand, defineRead, readIO } from "./effect-read";
import { firstWriteFailure, uncertainWrite } from "./infrastructure";
import {
  deliver,
  isErrorCode,
  wasTransmitted,
  watchUntilSettledEffect,
  type CapabilitySet,
  type CommandDefinition,
  type CommandError,
  type Effect,
  type MutationPlan,
} from "./runtime";
import { authenticatedContext, type RepositoryContext } from "./repository-context";
import type { IssuesGateway } from "./issue-gateway";
import type {
  CombinedStatus,
  PullRequest,
  PullRequestInput,
  PullRequestListInput,
  PullRequestsGateway,
} from "./pull-request-gateway";

const index = a.number({ integer: true, positive: true });
const page = a.number({ integer: true, positive: true, max: 1000 }).default(1);
const limit = a.number({ integer: true, positive: true, max: 100 }).default(30);
const duration = a.number({ positive: true, max: 3600 });
const interval = a.number({ positive: true, max: 3600, min: 1 }).default(5);
const remoteName = a.text({ pattern: /^[A-Za-z0-9][A-Za-z0-9._-]*$/ });
type Input = Record<string, unknown>;
type Resolved = {
  context: RepositoryContext;
  host: string;
  token: string;
  gateway: PullRequestsGateway;
  issues: IssuesGateway;
  git: CapabilitySet["git"];
  cwd: string;
};

/** Creates the settled v1 pull-request command catalog. */
export function createPullRequestCatalog(): CommandDefinition[] {
  return [
    read(
      "pr list",
      "List pull requests in a repository",
      scoped({
        state: a.oneOf(["open", "closed", "all"]).default("open"),
        base: a.text({ min: 1 }).optional(),
        head: a.text({ min: 1 }).optional(),
        author: a.text({ min: 1 }).optional(),
        label: a.array(a.text({ min: 1 })).default([]),
        milestone: a.text({ min: 1 }).optional(),
        sort: a.text({ min: 1 }).optional(),
        page,
        limit,
        all: a.boolean().optional(),
      }),
      list,
    ),
    read(
      "pr view",
      "Show one pull request, optionally with its comments",
      scoped({ index, comments: a.boolean().optional() }),
      Fx.fnUntraced(function* (input, resolved) {
        const item = yield* readIO(() => pull(input, resolved));
        return input.comments
          ? {
              ...item,
              comments: yield* readIO(() =>
                resolved.gateway.comments(
                  resolved.host,
                  resolved.token,
                  owner(resolved),
                  repo(resolved),
                  number(input.index),
                ),
              ),
            }
          : item;
      }),
    ),
    create(),
    edit(),
    mutation(
      "pr comment",
      "Add a comment to a pull request",
      scoped({ index, body: a.text({ min: 1 }) }),
      "pull_request.comment.create",
      Fx.fnUntraced(function* (input, resolved) {
        const comment = yield* commandIO(() =>
          resolved.gateway.comment(
            resolved.host,
            resolved.token,
            owner(resolved),
            repo(resolved),
            number(input.index),
            String(input.body),
          ),
        );
        return { comment };
      }),
    ),
    read(
      "pr diff",
      "Fetch a pull request's diff or patch",
      scoped({
        index,
        patch: a.boolean().optional(),
        binary: a.boolean().optional(),
        output: a.text({ min: 1 }).optional(),
      }),
      diff,
    ),
    checkout(),
    read(
      "pr checks",
      "Report check runs for a pull request",
      scoped({
        index,
        watch: a.boolean().optional(),
        // A one-second floor bounds the loop without hammering the Host.
        interval: interval,
        timeout: duration.default(300),
      }),
      checks,
    ),
    review(),
    merge(),
  ];
}
function create(): CommandDefinition {
  const input = scoped({
    title: a.text({ min: 1 }),
    body: a.text().optional(),
    base: a.text({ min: 1 }),
    head: a.text({ min: 1 }).optional(),
    assignee: a.array(a.text({ min: 1 })).default([]),
    label: a.array(a.text({ min: 1 })).default([]),
    milestone: a.text({ min: 1 }).optional(),
    reviewer: a.array(a.text({ min: 1 })).default([]),
  });
  return multi(
    "pr create",
    "Open a pull request from a head branch onto a base",
    input,
    (value) => {
      const effects = [effect("pull_request.create", "pull_request.create", String(value.title))];
      if (labels(value).length)
        effects.push(
          effect("pull_request.labels.replace", "pull_request.labels.replace", String(value.title)),
        );
      if (reviewers(value).length)
        effects.push(
          effect(
            "pull_request.reviewers.request",
            "pull_request.reviewers.request",
            String(value.title),
          ),
        );
      return effects;
    },
    Fx.fnUntraced(function* (input, resolved) {
      const created = yield* commandIO(() =>
        resolved.gateway.create(
          resolved.host,
          resolved.token,
          owner(resolved),
          repo(resolved),
          pullInput(input),
        ),
      );
      const effects = [
        effect("pull_request.create", "pull_request.create", target(created), "succeeded"),
      ];
      // Create defaults `label` to an empty list, which means "none", not "clear".
      const labeled = labels(input).length
        ? yield* replaceLabels(input, resolved, created, effects)
        : { ...created, effects };
      const action = "pull_request.reviewers.request";
      if (reviewers(input).length === 0) return labeled;
      if ("partial_error" in labeled && labeled.partial_error)
        return labeled.effects.at(-1)?.state === "unknown"
          ? { ...labeled, effects: [...labeled.effects, effect(action, action, target(created))] }
          : labeled;
      const requested = yield* Fx.result(
        commandIO(() =>
          resolved.gateway.reviewers(
            resolved.host,
            resolved.token,
            owner(resolved),
            repo(resolved),
            created.index,
            reviewers(input),
          ),
        ),
      );
      if (requested._tag === "Failure") {
        const details = uncertainWrite(requested.failure);
        return {
          ...labeled,
          effects: [
            ...labeled.effects,
            effect(action, action, target(created), details ? "unknown" : "failed", details),
          ],
          partial_error: partial(
            requested.failure,
            details
              ? "Pull request was created, but reviewer requests could not be confirmed"
              : "Pull request was created, but requesting reviewers failed",
          ),
        };
      }
      return {
        ...labeled,
        effects: [...labeled.effects, effect(action, action, target(created), "succeeded")],
      };
    }),
  );
}
function edit(): CommandDefinition {
  const input = scoped({
    index,
    title: a.text({ min: 1 }).optional(),
    body: a.text().optional(),
    base: a.text({ min: 1 }).optional(),
    assignee: a.array(a.text({ min: 1 })).optional(),
    label: a.array(a.text({ min: 1 })).optional(),
    milestone: a.text({ min: 1 }).optional(),
  });
  return multi(
    "pr edit",
    "Change a pull request's title, body, base, labels, or assignees",
    input,
    (value) => [
      ...(sendsPatch(value)
        ? [effect("pull_request.edit", "pull_request.edit", String(value.index))]
        : []),
      ...(Array.isArray(value.label)
        ? [
            effect(
              "pull_request.labels.replace",
              "pull_request.labels.replace",
              String(value.index),
            ),
          ]
        : []),
    ],
    Fx.fnUntraced(function* (input, resolved) {
      // A labels-only edit has nothing to PATCH, so read the pull request for the result instead
      // of sending the Host an empty change.
      if (!sendsPatch(input)) {
        const item = yield* commandIO(() => pull(input, resolved));
        return yield* replaceLabels(input, resolved, item, []);
      }
      const edited = yield* commandIO(() =>
        resolved.gateway.edit(
          resolved.host,
          resolved.token,
          owner(resolved),
          repo(resolved),
          number(input.index),
          pullInput(input),
        ),
      );
      return yield* replaceLabels(input, resolved, edited, [
        effect("pull_request.edit", "pull_request.edit", target(edited), "succeeded"),
      ]);
    }),
  );
}
function checkout(): CommandDefinition {
  const input = scoped({
    index,
    branch: a.text({ min: 1 }).optional(),
    force: a.boolean().optional(),
    remote: remoteName.optional(),
  });
  return multi(
    "pr checkout",
    "Check out a pull request's head branch locally",
    input,
    // The remote is where the fetch reads from, so the plan names it before it is approved. It
    // reads null for the inferred form, which the plan cannot resolve without the working
    // directory.
    (value) => [
      effect("git.checkout", "checkout_pull_request", String(value.index), "planned", {
        remote: value.remote ?? null,
      }),
    ],
    Fx.fnUntraced(function* (value, resolved) {
      // Remote inference runs in exactly one configuration: Human mode, no explicit repository,
      // and a working directory whose remote matches a configured Host profile. An explicit
      // remote is the only way the same Git work is reachable anywhere else, Request mode above
      // all, so it takes precedence over whatever inference found. Either way the name refers to
      // a remote of the working directory, which is where the fetch and the switch land.
      const remote = stringOrUndefined(value.remote) ?? resolved.context.remote_name;
      if (!remote)
        return {
          effects: [effect("git.checkout", "checkout_pull_request", String(value.index), "failed")],
          partial_error: {
            code: "git.remote_required",
            message: "Pull request checkout requires a Git remote",
            // Naming `--remote` to a Request-mode caller would describe argv it cannot send, and
            // this leaf can be reached by both callers.
            details: { recovery: value.__mode === "human" ? "--remote NAME" : "input.remote" },
          },
        };
      const git = resolved.git;
      if (!git)
        return {
          effects: [
            effect("git.checkout", "checkout_pull_request", String(value.index), "failed", {
              remote,
            }),
          ],
          partial_error: {
            code: "git.unavailable",
            message: "Git checkout support is unavailable",
            details: {},
          },
        };
      const branch = stringOrUndefined(value.branch) ?? `pr-${number(value.index)}`;
      const checkedOut = yield* commandIO(() =>
        git.checkoutPull(resolved.cwd, remote, number(value.index), branch, value.force === true),
      );
      if (!checkedOut.ok)
        return {
          effects: [
            effect("git.checkout", "checkout_pull_request", String(value.index), "failed", {
              remote,
            }),
          ],
          diagnostics: checkedOut.diagnostics,
          partial_error: {
            code: "git.checkout_failed",
            message: "Pull request fetch or checkout failed",
            details: { branch },
          },
        };
      return {
        branch,
        effects: [
          effect("git.checkout", "checkout_pull_request", String(value.index), "succeeded", {
            remote,
          }),
        ],
        diagnostics: checkedOut.diagnostics,
      };
    }),
  );
}
function review(): CommandDefinition {
  const input = scoped(
    {
      index,
      approve: a.boolean().optional(),
      request_changes: a.boolean().optional(),
      comment: a.boolean().optional(),
      body: a.text().optional(),
    },
    (value) =>
      [value.approve, value.request_changes, value.comment].filter(Boolean).length !== 1
        ? { message: "Choose exactly one review action" }
        : undefined,
  );
  return mutation(
    "pr review",
    "Submit a review approving, commenting, or requesting changes",
    input,
    "pull_request.review",
    Fx.fnUntraced(function* (input, resolved) {
      const event = input.approve
        ? "APPROVED"
        : input.request_changes
          ? "REQUEST_CHANGES"
          : "COMMENT";
      yield* commandIO(() =>
        resolved.gateway.review(
          resolved.host,
          resolved.token,
          owner(resolved),
          repo(resolved),
          number(input.index),
          event,
          stringOrUndefined(input.body),
        ),
      );
      return {};
    }),
  );
}
function merge(): CommandDefinition {
  const input = scoped(
    {
      index,
      merge: a.boolean().optional(),
      rebase: a.boolean().optional(),
      rebase_merge: a.boolean().optional(),
      squash: a.boolean().optional(),
      fast_forward_only: a.boolean().optional(),
      delete_branch: a.boolean().optional(),
      match_head: a.text({ min: 1 }).optional(),
      when_checks_succeed: a.boolean().optional(),
    },
    (value) =>
      [value.merge, value.rebase, value.rebase_merge, value.squash, value.fast_forward_only].filter(
        Boolean,
      ).length !== 1
        ? { message: "Choose exactly one merge method" }
        : undefined,
  );
  const planned = (value: Input) => mergeEffects(value, String(value.index));
  return multi(
    "pr merge",
    "Merge a pull request using exactly one merge method",
    input,
    planned,
    Fx.fnUntraced(function* (input, resolved) {
      const method = input.merge
        ? "merge"
        : input.rebase
          ? "rebase"
          : input.rebase_merge
            ? "rebase-merge"
            : input.squash
              ? "squash"
              : "fast-forward-only";
      const target = indexTarget(input, resolved);
      const merged = yield* Fx.result(
        commandIO(() =>
          resolved.gateway.merge(
            resolved.host,
            resolved.token,
            owner(resolved),
            repo(resolved),
            number(input.index),
            method,
            input.delete_branch === true,
            stringOrUndefined(input.match_head),
            input.when_checks_succeed === true,
          ),
        ),
      );
      if (merged._tag === "Failure")
        return yield* reconcileMerge(merged.failure, input, resolved, target);
      // A scheduled merge has not merged and has deleted nothing, so only the merge itself is
      // reported. Its outcome is unknown rather than planned: the Host accepted it and will run it
      // later, which is not the same as never having tried.
      if (merged.success.scheduled)
        return {
          scheduled: true,
          effects: [
            effect("pull_request.merge", "pull_request.merge", target, "unknown", {
              scheduled: true,
            }),
          ],
        };
      return {
        scheduled: false,
        effects: mergeEffects(input, target).map((item) => ({
          ...item,
          state: "succeeded" as const,
        })),
      };
    }),
    "same-request",
  );
}
/**
 * Reports what a failed merge call actually did, since its failure is not evidence that it did
 * nothing.
 *
 * Forgejo deletes the head branch inside the merge call, after the merge itself has landed, and
 * answers a refused deletion as the call's own failure. The statuses it answers with also cover a
 * refusal to merge at all, so the pull request is asked what happened rather than the status being
 * read as an answer it cannot give.
 *
 * Rethrow to leave the executor to state the plan's own effects if the request was never sent,
 * the Host will not answer the read, or the pull request remains unmerged after a lost answer or
 * a possible scheduled merge. Neither of those last two cases confirms a refusal.
 */
const reconcileMerge = Fx.fn("pr.merge.reconcile")(function* (
  error: unknown,
  input: Input,
  resolved: Resolved,
  target: string,
) {
  if (!wasTransmitted(error)) return yield* Fx.fail(error);
  const item = yield* Fx.result(commandIO(() => pull(input, resolved)));
  if (item._tag === "Failure") return yield* Fx.fail(error);
  const details = uncertainWrite(error);
  if (!item.success.merged) {
    if (details || input.when_checks_succeed === true) return yield* Fx.fail(error);
    return yield* Fx.fail({
      ...partial(error, "Merging the pull request failed"),
      effects: mergeEffects(input, target).map((effect) => ({
        ...effect,
        state: "failed" as const,
      })),
    });
  }
  const deleting = input.delete_branch === true;
  return {
    scheduled: false,
    effects: [
      effect("pull_request.merge", "pull_request.merge", target, "succeeded"),
      ...(deleting
        ? [
            effect(
              "branch.delete",
              "branch.delete",
              target,
              details ? "unknown" : "failed",
              details,
            ),
          ]
        : []),
    ],
    // The read says the pull request is merged, not that this call is what merged it, so the
    // message states the state rather than narrating an attempt.
    partial_error:
      deleting && !details
        ? {
            code: "pull_request.branch_delete_failed",
            message: "Pull request is merged, but its head branch was not deleted",
            details: { cause: errorCode(error) },
          }
        : partial(
            error,
            deleting
              ? "Pull request is merged, but head branch deletion could not be confirmed"
              : "Pull request is merged, but the merge call reported a failure",
          ),
  };
});
/**
 * Plans the merge and, when requested, the Host-side branch deletion it performs in the same call.
 */
function mergeEffects(input: Input, target: string): Effect[] {
  const effects = [effect("pull_request.merge", "pull_request.merge", target)];
  if (input.delete_branch === true) effects.push(effect("branch.delete", "branch.delete", target));
  return effects;
}
function read(
  name: string,
  description: string,
  input: z.ZodType<Input>,
  handler: (
    input: Input,
    resolved: Resolved,
    capabilities: CapabilitySet,
  ) => Fx.Effect<Record<string, unknown>, unknown>,
): CommandDefinition {
  return defineRead(
    {
      name,
      description,
      input,
      mutation: false,
      plan: emptyPlan(name),
    },
    Fx.fn(name)(function* (input, capabilities) {
      const resolved = yield* resolveEffect(input, capabilities);
      const result = yield* handler(input, resolved, capabilities);
      return { result, context: context(resolved.context) };
    }),
  );
}
function mutation(
  name: string,
  description: string,
  input: z.ZodType<Input>,
  action: string,
  handler: (input: Input, resolved: Resolved) => Fx.Effect<Record<string, unknown>, unknown>,
): CommandDefinition {
  return multi(
    name,
    description,
    input,
    (value) => [effect(action, action, String(value.index))],
    Fx.fnUntraced(function* (input, resolved) {
      const outcome = yield* handler(input, resolved);
      // Append rather than assign, so a handler that reports its own extra effect keeps it
      // instead of having it silently dropped here.
      return {
        ...outcome,
        effects: [
          ...(Array.isArray(outcome.effects) ? (outcome.effects as Effect[]) : []),
          effect(action, action, indexTarget(input, resolved), "succeeded"),
        ],
      };
    }),
  );
}
function multi(
  name: string,
  description: string,
  input: z.ZodType<Input>,
  planned: (input: Input) => Effect[],
  handler: (input: Input, resolved: Resolved) => Fx.Effect<Record<string, unknown>, unknown>,
  relatedEffects: "sequential" | "same-request" = "sequential",
): CommandDefinition {
  return defineCommand(
    {
      name,
      description,
      input,
      mutation: true,
      plan: (input) => ({
        command: name,
        input,
        targets: planned(input).map((item) => item.target),
        effects: planned(input),
      }),
    },
    Fx.fn(name)(function* (input, capabilities) {
      const resolved = yield* resolveEffect(input, capabilities);
      const handled = yield* handler(input, resolved).pipe(
        Fx.mapError((error) =>
          relatedEffects === "sequential" ? firstWriteFailure(error, planned(input)) : error,
        ),
      );
      const { effects, partial_error, diagnostics, ...result } = handled;
      return {
        result,
        context: context(resolved.context),
        ...(Array.isArray(effects) ? { effects: effects as Effect[] } : {}),
        ...(partial_error ? { partial_error: partial_error as CommandError } : {}),
        ...(Array.isArray(diagnostics)
          ? { diagnostics: diagnostics as import("./runtime").Diagnostic[] }
          : {}),
      };
    }),
  );
}
const list = Fx.fn("pull.list")(function* (input: Input, resolved: Resolved) {
  const filter = toList(input);
  const items: PullRequest[] = [];
  let current = filter.page;
  do {
    const next = yield* readIO(() =>
      resolved.gateway.list(resolved.host, resolved.token, owner(resolved), repo(resolved), {
        ...filter,
        page: current,
      }),
    );
    items.push(
      ...next.filter((item) => labels(input).every((label) => item.labels.includes(label))),
    );
    if (!input.all || next.length < filter.limit || items.length >= 1000)
      return {
        items: items.slice(0, 1000),
        truncated: items.length >= 1000 && next.length === filter.limit,
      };
    current += 1;
  } while (current <= 1000);
  return { items: items.slice(0, 1000), truncated: true };
});
const diff = Fx.fn("pr.diff")(function* (
  input: Input,
  resolved: Resolved,
  capabilities: CapabilitySet,
) {
  const bytes = yield* readIO(() =>
    resolved.gateway.diff(
      resolved.host,
      resolved.token,
      owner(resolved),
      repo(resolved),
      number(input.index),
      input.patch === true,
      input.binary === true,
    ),
  );
  if (input.__mode === "human")
    return {
      diff: new TextDecoder().decode(bytes),
      bytes: bytes.byteLength,
      media_type: "text/plain",
    };
  const output = capabilities.output;
  if (!output) return yield* Fx.fail(new Error("output.unavailable"));
  return yield* readIO(() => deliver(output, bytes, "text/plain", stringOrUndefined(input.output)));
});
const checks = Fx.fn("pr.checks")(function* (
  input: Input,
  resolved: Resolved,
  capabilities: CapabilitySet,
) {
  const { value, attempts } = yield* watchUntilSettledEffect(
    capabilities,
    {
      watch: input.watch === true,
      interval: number(input.interval),
      timeout: number(input.timeout),
    },
    Fx.fnUntraced(function* () {
      const item = yield* readIO(() => pull(input, resolved));
      const combined = item.head_sha
        ? yield* readIO(() =>
            resolved.gateway.statuses(
              resolved.host,
              resolved.token,
              owner(resolved),
              repo(resolved),
              item.head_sha!,
            ),
          )
        : { state: null, total_count: 0, statuses: [] };
      return { item, combined };
    }),
    settledChecks,
  );
  const statuses = value.combined.statuses;
  const settled = settledChecks(value);
  return {
    pull_request: value.item,
    statuses,
    actions_runs: [],
    watching: input.watch === true,
    complete: settled,
    state: value.combined.state,
    // `complete` and `passing` answer different questions, and a caller gating a merge needs
    // both. `passing` is the verdict, read from the Host's own rollup. It deliberately mirrors
    // the Host's merge gate rather than being this CLI's own opinion: IsPullCommitStatusPass
    // answers with state.IsSuccess(), so "success" passes and every other state, "skipped"
    // included, does not. Keep the two in step, or this command answers the merge question
    // differently from the Host that decides it.
    passing: settled && value.combined.state === "success",
    total_count: value.combined.total_count,
    attempts,
  };
});
/**
 * Reports whether every check on a head has reached a state the Host will not revise.
 *
 * Settledness is read from the per-check list: "pending" is the contract's only unsettled
 * CommitStatusState, and an empty list is not settled either, because the Host writes no status
 * row until a check registers, so it means "nothing has reported yet", never "green". Watching
 * therefore runs to the timeout on a head that never gets a check. The rollup cannot stand in for
 * settledness, since it reports the worst check and so says "failure" while others still run.
 */
function settledChecks(polled: { combined: CombinedStatus }): boolean {
  const statuses = polled.combined.statuses;
  return statuses.length > 0 && !statuses.some((status) => status.state === "pending");
}
const replaceLabels = Fx.fn("pull_request.labels.replace")(function* (
  value: Input,
  resolved: Resolved,
  item: PullRequest,
  effects: Effect[],
) {
  if (!Array.isArray(value.label)) return { ...item, effects };
  // An empty set is an explicit clear, so it is sent rather than skipped.
  const replacement = yield* Fx.result(
    commandIO(() =>
      resolved.issues.replaceLabels(
        resolved.host,
        resolved.token,
        owner(resolved),
        repo(resolved),
        item.index,
        labels(value),
      ),
    ),
  );
  const action = "pull_request.labels.replace";
  if (replacement._tag === "Failure") {
    const details = uncertainWrite(replacement.failure);
    return {
      ...item,
      effects: [
        ...effects,
        effect(action, action, target(item), details ? "unknown" : "failed", details),
      ],
      partial_error: partial(
        replacement.failure,
        details
          ? "The pull request’s label change could not be confirmed"
          : effects.length
            ? "Pull request was changed, but replacing labels failed"
            : "Replacing the pull request's labels failed",
      ),
    };
  }
  return { ...item, effects: [...effects, effect(action, action, target(item), "succeeded")] };
});
const resolveEffect = Fx.fn("pull-request.resolve")(function* (
  input: Input,
  capabilities: CapabilitySet,
) {
  const { context, authenticated } = yield* authenticatedContext(
    {
      host: stringOrUndefined(input.host),
      repo: stringOrUndefined(input.repo),
      environmentHost: capabilities.environment.FORGEJO_HOST,
      requestMode: input.__mode === "request",
      requireRepository: true,
    },
    capabilities,
  );
  if (!capabilities.pullRequests) return yield* Fx.fail(new Error("pull_request.unavailable"));
  if (!capabilities.issues) return yield* Fx.fail(new Error("issue.unavailable"));
  return {
    context,
    host: authenticated.profile.url,
    token: authenticated.token,
    gateway: capabilities.pullRequests,
    issues: capabilities.issues,
    git: capabilities.git,
    cwd: capabilities.cwd,
  } satisfies Resolved;
});
function scoped<F extends Parameters<typeof a.object>[0]>(
  shape: F,
  ...rules: NonNullable<Parameters<typeof a.object>[1]>
) {
  return a.object({ ...repositoryFields, ...shape }, rules);
}
function toList(input: Input): PullRequestListInput {
  return {
    state: input.state === "closed" || input.state === "all" ? input.state : "open",
    base: stringOrUndefined(input.base),
    head: stringOrUndefined(input.head),
    author: stringOrUndefined(input.author),
    milestone: stringOrUndefined(input.milestone),
    sort: stringOrUndefined(input.sort),
    page: number(input.page),
    limit: number(input.limit),
  };
}
function pullInput(input: Input): PullRequestInput {
  return {
    title: stringOrUndefined(input.title),
    body: stringOrUndefined(input.body),
    base: stringOrUndefined(input.base),
    head: stringOrUndefined(input.head),
    assignees: Array.isArray(input.assignee) ? strings(input.assignee) : undefined,
    milestone: stringOrUndefined(input.milestone),
  };
}
/**
 * Reports whether an edit must PATCH the pull request.
 *
 * Only labels go through their own endpoint, so an edit that sets labels and nothing else skips the
 * PATCH. An edit with no fields at all still sends it, as it always has.
 */
function sendsPatch(input: Input): boolean {
  return (
    !Array.isArray(input.label) ||
    Object.values(pullInput(input)).some((value) => value !== undefined)
  );
}
function pull(input: Input, resolved: Resolved): Promise<PullRequest> {
  return resolved.gateway.get(
    resolved.host,
    resolved.token,
    owner(resolved),
    repo(resolved),
    number(input.index),
  );
}
function owner(resolved: Resolved): string {
  return required(resolved.context.owner);
}
function repo(resolved: Resolved): string {
  return required(resolved.context.name);
}
function target(item: PullRequest): string {
  return `${item.repository}#${item.index}`;
}
function indexTarget(input: Input, resolved: Resolved): string {
  return `${owner(resolved)}/${repo(resolved)}#${number(input.index)}`;
}
function effect(
  effect_id: string,
  action: string,
  target: string,
  state: Effect["state"] = "planned",
  details: Record<string, unknown> = {},
): Effect {
  return { effect_id, action, target, state, details };
}
function emptyPlan(command: string): (input: Input) => MutationPlan {
  return (input) => ({ command, input, targets: [], effects: [] });
}
function context(value: RepositoryContext): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
}
function required(value: string | undefined): string {
  if (!value) throw new Error("repo.required");
  return value;
}
function number(value: unknown): number {
  return typeof value === "number" ? value : 0;
}
function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}
function labels(value: Input): string[] {
  return strings(value.label);
}
function reviewers(value: Input): string[] {
  return strings(value.reviewer);
}
function partial(error: unknown, message: string): CommandError {
  return { code: errorCode(error), message, details: {} };
}
/**
 * Reads the code a failure reports, whichever of the two shapes it arrived in.
 *
 * A bare `Error` carries its code as the message, while a typed failure carries an explicit
 * `code` and is the only shape that can also carry details. Reading only the message turned every
 * typed failure reaching a merge reconciliation into a generic request failure, which is how a
 * caller told that a merge landed lost the reason the call reported one.
 */
function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (isErrorCode(code)) return code;
  return error instanceof Error && isErrorCode(error.message)
    ? error.message
    : "pull_request.request_failed";
}
