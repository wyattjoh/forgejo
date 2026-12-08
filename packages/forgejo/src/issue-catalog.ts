import { Effect as Fx } from "effect";
import type { z } from "zod";
import { authored as a, repositoryFields } from "./authored-input";
import { commandIO, defineCommand, defineRead, readIO } from "./effect-read";
import { firstWriteFailure, uncertainWrite } from "./infrastructure";
import {
  isErrorCode,
  type CapabilitySet,
  type CommandDefinition,
  type CommandError,
  type Effect,
  type MutationPlan,
} from "./runtime";
import { authenticatedContext, type RepositoryContext } from "./repository-context";
import type { Issue, IssueInput, IssueListInput, IssuesGateway } from "./issue-gateway";

const index = a.number({ integer: true, positive: true });
const page = a.number({ integer: true, positive: true, max: 1000 }).default(1);
const limit = a.number({ integer: true, positive: true, max: 100 }).default(30);
type Input = Record<string, unknown>;
type Resolved = { context: RepositoryContext; host: string; token: string; gateway: IssuesGateway };

/** Creates the settled v1 issue command catalog. */
export function createIssueCatalog(): CommandDefinition[] {
  return [
    read("issue list", "List issues in a repository", listInput(), list),
    read(
      "issue view",
      "Show one issue, optionally with its comments",
      scoped({ index, comments: a.boolean().optional() }),
      Fx.fnUntraced(function* (input, resolved) {
        const item = yield* readIO(() => issue(input, resolved));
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
    state("issue close", "Close an issue", "closed"),
    state("issue reopen", "Reopen a closed issue", "open"),
    comment(),
    mutation(
      "issue delete",
      "Permanently delete an issue",
      scoped({ index }),
      "issue.delete",
      Fx.fnUntraced(function* (input, resolved) {
        yield* commandIO(() =>
          resolved.gateway.remove(
            resolved.host,
            resolved.token,
            owner(resolved),
            repo(resolved),
            number(input.index),
          ),
        );
        return {};
      }),
    ),
    pin("issue pin", "Pin an issue to the top of the list", true),
    pin("issue unpin", "Remove an issue's pin", false),
    read(
      "issue status",
      "Summarize open issues in a repository",
      scoped({}),
      Fx.fnUntraced(function* (input, resolved) {
        const items = yield* readIO(() =>
          resolved.gateway.list(resolved.host, resolved.token, owner(resolved), repo(resolved), {
            ...toList(input),
            state: "open",
            assignees: [],
          }),
        );
        return { open: items.length, items };
      }),
    ),
  ];
}
function listInput(): z.ZodType<Input> {
  return scoped({
    state: a.oneOf(["open", "closed", "all"]).default("open"),
    label: a.array(a.text({ min: 1 })).default([]),
    assignee: a.array(a.text({ min: 1 })).default([]),
    author: a.text({ min: 1 }).optional(),
    mention: a.text({ min: 1 }).optional(),
    milestone: a.text({ min: 1 }).optional(),
    search: a.text({ min: 1 }).optional(),
    type: a.oneOf(["issues", "pulls"]).optional(),
    sort: a.text({ min: 1 }).optional(),
    page,
    limit,
    all: a.boolean().optional(),
  });
}
function create(): CommandDefinition {
  const input = scoped({
    title: a.text({ min: 1 }),
    body: a.text().optional(),
    assignee: a.array(a.text({ min: 1 })).default([]),
    label: a.array(a.text({ min: 1 })).default([]),
    milestone: a.text({ min: 1 }).optional(),
    due_date: a.text({ min: 1 }).optional(),
  });
  return multi(
    "issue create",
    "Open an issue, with optional labels and assignees",
    input,
    (value) =>
      labels(value).length
        ? [
            effect("issue.create", "issue.create", String(value.title)),
            effect("issue.labels.replace", "issue.labels.replace", String(value.title)),
          ]
        : [effect("issue.create", "issue.create", String(value.title))],
    Fx.fnUntraced(function* (value, resolved) {
      const created = yield* commandIO(() =>
        resolved.gateway.create(
          resolved.host,
          resolved.token,
          owner(resolved),
          repo(resolved),
          issueInput(value),
        ),
      );
      const effects = [effect("issue.create", "issue.create", target(created), "succeeded")];
      // Create defaults `label` to an empty list, which means "none", not "clear", so only a
      // non-empty set earns the label write its plan promised.
      return labels(value).length
        ? yield* replaceLabels(value, resolved, created, effects)
        : { ...created, effects };
    }),
  );
}
function edit(): CommandDefinition {
  const input = scoped(
    {
      index,
      title: a.text({ min: 1 }).optional(),
      body: a.text().optional(),
      assignee: a.array(a.text({ min: 1 })).optional(),
      label: a.array(a.text({ min: 1 })).optional(),
      milestone: a.text({ min: 1 }).optional(),
      due_date: a.text({ min: 1 }).optional(),
    },
    (value) =>
      Object.keys(value).every((key) => ["host", "repo", "index"].includes(key))
        ? { message: "Expected an issue change" }
        : undefined,
  );
  return multi(
    "issue edit",
    "Change an issue's title, body, labels, assignees, or due date",
    input,
    (value) => [
      ...(edits(value) ? [effect("issue.edit", "issue.edit", String(value.index))] : []),
      ...(Array.isArray(value.label)
        ? [effect("issue.labels.replace", "issue.labels.replace", String(value.index))]
        : []),
    ],
    Fx.fnUntraced(function* (value, resolved) {
      // A labels-only edit has nothing to PATCH, so read the issue for the result instead of
      // sending the Host an empty change.
      if (!edits(value)) {
        const item = yield* commandIO(() => issue(value, resolved));
        return yield* replaceLabels(value, resolved, item, []);
      }
      const edited = yield* commandIO(() =>
        resolved.gateway.edit(
          resolved.host,
          resolved.token,
          owner(resolved),
          repo(resolved),
          number(value.index),
          issueInput(value),
        ),
      );
      return yield* replaceLabels(value, resolved, edited, [
        effect("issue.edit", "issue.edit", target(edited), "succeeded"),
      ]);
    }),
  );
}
function state(name: string, description: string, next: "open" | "closed"): CommandDefinition {
  return mutation(
    name,
    description,
    scoped({ index }),
    `issue.${next}`,
    Fx.fnUntraced(function* (input, resolved) {
      return yield* commandIO(() =>
        resolved.gateway.edit(
          resolved.host,
          resolved.token,
          owner(resolved),
          repo(resolved),
          number(input.index),
          {
            title: undefined,
            body: undefined,
            assignees: undefined,
            milestone: undefined,
            dueDate: undefined,
            state: next,
          },
        ),
      );
    }),
  );
}
function comment(): CommandDefinition {
  return mutation(
    "issue comment",
    "Add a comment to an issue",
    scoped({ index, body: a.text({ min: 1 }) }),
    "issue.comment.create",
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
  );
}
function pin(name: string, description: string, pinned: boolean): CommandDefinition {
  return mutation(
    name,
    description,
    scoped({ index }),
    pinned ? "issue.pin" : "issue.unpin",
    Fx.fnUntraced(function* (input, resolved) {
      yield* commandIO(() =>
        resolved.gateway.pin(
          resolved.host,
          resolved.token,
          owner(resolved),
          repo(resolved),
          number(input.index),
          pinned,
        ),
      );
      return {};
    }),
  );
}
function read(
  name: string,
  description: string,
  input: z.ZodType<Input>,
  handler: (input: Input, resolved: Resolved) => Fx.Effect<Record<string, unknown>, unknown>,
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
      const result = yield* handler(input, resolved);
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
        Fx.mapError((error) => firstWriteFailure(error, planned(input))),
      );
      const { effects, partial_error, ...result } = handled;
      return {
        result,
        context: context(resolved.context),
        ...(Array.isArray(effects) ? { effects: effects as Effect[] } : {}),
        ...(partial_error ? { partial_error: partial_error as CommandError } : {}),
      };
    }),
  );
}
const list = Fx.fn("issue.list")(function* (input: Input, resolved: Resolved) {
  const filter = toList(input);
  const items: Issue[] = [];
  let current = filter.page;
  do {
    const next = yield* readIO(() =>
      resolved.gateway.list(resolved.host, resolved.token, owner(resolved), repo(resolved), {
        ...filter,
        page: current,
      }),
    );
    items.push(...next);
    if (!input.all || next.length < filter.limit || items.length >= 1000)
      return {
        items: items.slice(0, 1000),
        truncated: items.length >= 1000 && next.length === filter.limit,
      };
    current += 1;
  } while (current <= 1000);
  return { items: items.slice(0, 1000), truncated: true };
});
const replaceLabels = Fx.fn("issue.labels.replace")(function* (
  value: Input,
  resolved: Resolved,
  item: Issue,
  effects: Effect[],
) {
  if (!Array.isArray(value.label)) return { ...item, effects };
  // An empty set is an explicit clear, so it is sent rather than skipped.
  const replacement = yield* Fx.result(
    commandIO(() =>
      resolved.gateway.replaceLabels(
        resolved.host,
        resolved.token,
        owner(resolved),
        repo(resolved),
        item.index,
        labels(value),
      ),
    ),
  );
  const action = "issue.labels.replace";
  if (replacement._tag === "Failure") {
    const details = uncertainWrite(replacement.failure);
    return {
      ...item,
      effects: [
        ...effects,
        effect(action, action, target(item), details ? "unknown" : "failed", details),
      ],
      partial_error: failure(
        replacement.failure,
        details
          ? "The issue’s label change could not be confirmed"
          : effects.length
            ? "Issue was changed, but a later effect failed"
            : "Replacing the issue's labels failed",
      ),
    };
  }
  return { ...item, effects: [...effects, effect(action, action, target(item), "succeeded")] };
});
const resolveEffect = Fx.fn("issue.resolve")(function* (input: Input, capabilities: CapabilitySet) {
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
  if (!capabilities.issues) return yield* Fx.fail(new Error("issue.unavailable"));
  return {
    context,
    host: authenticated.profile.url,
    token: authenticated.token,
    gateway: capabilities.issues,
  } satisfies Resolved;
});
function scoped<F extends Parameters<typeof a.object>[0]>(
  shape: F,
  ...rules: NonNullable<Parameters<typeof a.object>[1]>
) {
  return a.object({ ...repositoryFields, ...shape }, rules);
}
function toList(input: Input): IssueListInput {
  return {
    state: input.state === "closed" || input.state === "all" ? input.state : "open",
    labels: labels(input),
    assignees: strings(input.assignee),
    author: stringOrUndefined(input.author),
    mention: stringOrUndefined(input.mention),
    milestone: stringOrUndefined(input.milestone),
    search: stringOrUndefined(input.search),
    type: input.type === "issues" || input.type === "pulls" ? input.type : undefined,
    sort: stringOrUndefined(input.sort),
    page: number(input.page),
    limit: number(input.limit),
  };
}
function issueInput(input: Input): IssueInput {
  return {
    title: stringOrUndefined(input.title),
    body: stringOrUndefined(input.body),
    assignees: Array.isArray(input.assignee) ? strings(input.assignee) : undefined,
    milestone: stringOrUndefined(input.milestone),
    dueDate: stringOrUndefined(input.due_date),
    state: undefined,
  };
}
/** Reports whether an edit changes any issue field besides its labels, which need no PATCH. */
function edits(input: Input): boolean {
  return Object.values(issueInput(input)).some((value) => value !== undefined);
}
function owner(resolved: Resolved): string {
  return required(resolved.context.owner);
}
function repo(resolved: Resolved): string {
  return required(resolved.context.name);
}
function issue(input: Input, resolved: Resolved): Promise<Issue> {
  return resolved.gateway.get(
    resolved.host,
    resolved.token,
    owner(resolved),
    repo(resolved),
    number(input.index),
  );
}
function target(item: Issue): string {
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
function failure(error: unknown, message: string): CommandError {
  const code =
    error instanceof Error && isErrorCode(error.message) ? error.message : "issue.request_failed";
  return { code, message, details: {} };
}
