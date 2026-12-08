import { createHmac, timingSafeEqual } from "node:crypto";
import {
  connectForgejo,
  createCommandCatalog,
  type ForgejoClient,
  type CommandDefinition,
  type CommandOutcome,
} from "@wyattjoh/forgejo";
import { Server, type CallToolResult, type Tool } from "@modelcontextprotocol/server";
import { Effect, type Scope } from "effect";
import { z } from "zod";
import { authored as a, projectInput } from "@wyattjoh/forgejo/internal/authored-input";
import { decodeCommandInput } from "@wyattjoh/forgejo/internal/effect-read";
import type { AuthenticatedUser } from "./auth";
import { cacheSwagger } from "./swagger-cache";
import { exploreTools, toolResult } from "./explore";
import type { McpConfig } from "./config";
import packageJson from "../package.json";
import {
  createTaskResult,
  declaresTasks,
  registerTaskHandlers,
  TASKS_EXTENSION,
  taskOperations,
  tasksRequired,
  type TaskOwner,
  type TaskProgress,
  type TaskRecord,
  type TaskStore,
} from "./tasks";
import {
  observeWatch,
  unobservedTimeout,
  watchPrDescription,
  watchPrName,
  watchPrSchema,
  type WatchPayload,
} from "./watch";

const omitted = new Set([
  "auth login",
  "auth logout",
  "auth status",
  "smoke echo",
  "repo clone",
  // These need Forgejo's write:user or write:organization scope (POST /user/repos sits in the
  // /user route group; DELETE /repos/{owner}/{repo} checks the owner's category), which would
  // also let an exchanged token add SSH keys or OAuth apps. The CLI still offers them.
  "repo create",
  "repo delete",
  "pr checkout",
  "pr diff",
  "run download",
  "workflow list",
  "workflow view",
  "api",
]);
const localFields = new Set([
  "host",
  "source",
  "remote",
  "push",
  "clone",
  "directory",
  "dir",
  "output",
  "log",
  "log_failed",
]);
function objectSchema(schema: z.ZodType<Record<string, unknown>>): z.ZodObject {
  if (schema instanceof z.ZodObject) return schema;
  throw new Error("Unsupported catalog input schema");
}
/** 2026-07-28 reads schemas without `$schema` as JSON Schema 2020-12, so emit that dialect. */
function inputSchema(schema: z.ZodType): Tool["inputSchema"] {
  return z.toJSONSchema(schema, { target: "draft-2020-12", io: "input" }) as Tool["inputSchema"];
}
/**
 * The commands exposed as MCP tools. Mutations are listed whenever writes are enabled; calling one
 * without `forgejo:write` triggers a step-up challenge before dispatch.
 *
 * @param config Deployment configuration; `readOnly` hides every mutation.
 * @returns The exposed command definitions.
 */
export function mcpCatalog(config: McpConfig): CommandDefinition[] {
  return createCommandCatalog().filter(
    (definition) => !omitted.has(definition.name) && (!definition.mutation || !config.readOnly),
  );
}
/**
 * Tool names of the exposed mutations, as MCP clients call them.
 *
 * @param config Deployment configuration.
 * @returns Mutation tool names.
 */
export function mutationToolNames(config: McpConfig): Set<string> {
  return new Set(
    mcpCatalog(config)
      .filter((definition) => definition.mutation)
      .map((definition) => definition.name.replaceAll(" ", "_")),
  );
}
/** Sign existing runtime grants with the user and client so approval cannot cross identities. */
function approvalMac(raw: string, user: AuthenticatedUser, key: string): string {
  return createHmac("sha256", Buffer.from(key, "base64"))
    .update(`${user.subject}:${user.clientId}:${raw}`)
    .digest("base64url");
}
function unwrapApproval(
  approval: string | undefined,
  user: AuthenticatedUser,
  key: string,
): string | undefined {
  if (!approval) return undefined;
  const [raw, signature, extra] = approval.split(".");
  if (!raw || !signature || extra !== undefined) return undefined;
  const expected = Buffer.from(approvalMac(raw, user, key)),
    supplied = Buffer.from(signature);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied)
    ? raw
    : undefined;
}

/** MCP tool failure with the same text content on either transport. */
export const toolFailure = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true,
});

/** Safe wire error for failures to connect to Forgejo or run a tool. */
export const failedRequest = toolFailure(
  "Forgejo request failed; reconnect if your authorization has expired.",
);
const minute = 60_000;
/** One swagger cache for the process, since each HTTP request builds a new server. */
const swaggerFetch = cacheSwagger(fetch);
const connectCached: typeof connectForgejo = (options) =>
  connectForgejo({ fetch: swaggerFetch, ...options });

/** Connect the authenticated Forgejo identity, with cancellation from the MCP request. */
export async function connectAuthenticated(
  config: McpConfig,
  user: AuthenticatedUser,
  signal: AbortSignal,
  connect: typeof connectForgejo = connectCached,
): Promise<ForgejoClient> {
  const client = await connect({ host: config.forgejoHost, token: user.forgejoToken, signal });
  if (client.profile.identity?.id !== user.identity.id) throw new Error("Forgejo identity changed");
  return client;
}

/** Prepare the catalog input and apply the shared MCP control fields at invocation. */
function catalogInvocation(
  config: McpConfig,
  user: AuthenticatedUser,
  client: ForgejoClient,
  args: Record<string, unknown>,
) {
  const { _approval, _dry_run, ...input } = args;
  const approval = unwrapApproval(
    typeof _approval === "string" ? _approval : undefined,
    user,
    config.approvalKey,
  );
  const invoke = (command: string, args: Record<string, unknown>) =>
    client.invoke(command, args, { approval, dryRun: _dry_run === true });
  return { input, invoke };
}

/**
 * Render a catalog outcome, binding approval grants to the admitted user and client.
 * @param config Deployment approval signing configuration.
 * @param user Admitted request identity.
 * @param outcome Shared runtime outcome.
 * @returns The MCP tool result on either transport.
 */
export function catalogOutcome(
  config: McpConfig,
  user: AuthenticatedUser,
  outcome: CommandOutcome,
) {
  for (const step of outcome.next_steps) {
    if (step.action === "approve") {
      step.grant = `${step.grant}.${approvalMac(step.grant, user, config.approvalKey)}`;
      if (outcome.error?.code === "approval.required")
        outcome.error.details.approve = { _approval: step.grant };
    }
  }
  return toolResult(outcome, outcome.status === "error");
}

/** Build the shared wire descriptor and validator for one exposed catalog leaf. */
export function catalogTool(config: McpConfig, definition: CommandDefinition) {
  const shape = Object.fromEntries(
    Object.entries(objectSchema(definition.input).shape).filter(([name]) => !localFields.has(name)),
  ) as z.ZodRawShape;
  const schema = projectInput({
    ...shape,
    _approval: a
      .text()
      .optional()
      .describe("Approval grant returned for these exact command inputs").zod,
    _dry_run: a.boolean().optional().describe("Preview a mutation without executing it").zod,
  });
  return {
    schema,
    tool: {
      name: definition.name.replaceAll(" ", "_"),
      description: `${definition.description}. Operates on ${config.forgejoHost} as the signed-in Forgejo user.${definition.mutation ? " First call returns planned effects and an approval grant; repeat identical inputs with _approval to execute." : ""}`,
      inputSchema: inputSchema(schema),
      annotations: {
        readOnlyHint: !definition.mutation,
        destructiveHint: definition.mutation,
        openWorldHint: true,
      },
    },
  };
}
type StandardTool = {
  tool: ReturnType<typeof catalogTool>["tool"];
  schema: z.ZodType<Record<string, unknown>>;
  run(
    user: AuthenticatedUser,
    client: ForgejoClient,
    args: Record<string, unknown>,
  ): Effect.Effect<CommandOutcome, unknown>;
};

/**
 * Validates and invokes a standard tool with the same errors on both transports.
 * @param config Deployment policy and approval signing configuration.
 * @param user The admitted request identity.
 * @param connected Lazily opens the request's Forgejo connection after validation.
 * @param entry The selected tool, or undefined if unknown or not exposed.
 * @param args The untrusted tool arguments.
 * @returns The public MCP call result.
 */
export const callStandardTool = Effect.fnUntraced(
  function* (
    config: McpConfig,
    user: AuthenticatedUser,
    connected: () => Promise<ForgejoClient>,
    entry: StandardTool | undefined,
    args: Record<string, unknown>,
  ) {
    if (!entry) return toolFailure("Unknown or unauthorized tool");
    const parsed = decodeCommandInput(entry.schema, args);
    if (!parsed.success) return toolFailure("Invalid tool arguments");
    const client = yield* Effect.tryPromise(connected);
    const outcome = yield* entry.run(user, client, parsed.data);
    return yield* Effect.try(() => catalogOutcome(config, user, outcome));
  },
  Effect.catch(() => Effect.succeed(failedRequest)),
);

/**
 * Derives the shared, non-Tasks tool registrations for either MCP server.
 */
export function standardTools(config: McpConfig): StandardTool[] {
  return [
    ...mcpCatalog(config).map((definition): StandardTool => ({
      ...catalogTool(config, definition),
      run: (user, client, args) =>
        Effect.tryPromise(() => {
          const { input, invoke } = catalogInvocation(config, user, client, args);
          return invoke(definition.name, input);
        }),
    })),
    ...exploreTools().map((explore): StandardTool => ({
      schema: explore.schema,
      run: (_user, client, args) => explore.run(client, args),
      tool: {
        name: explore.name,
        description: `${explore.description}. Operates on ${config.forgejoHost} as the signed-in Forgejo user.`,
        inputSchema: inputSchema(explore.schema),
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      },
    })),
  ];
}

/**
 * Describes the Tasks-only watch without registering its protocol handlers.
 */
export function watchDescriptor(config: McpConfig): StandardTool["tool"] {
  return {
    name: watchPrName,
    description: `${watchPrDescription}. Operates on ${config.forgejoHost} as the signed-in Forgejo user.`,
    inputSchema: inputSchema(watchPrSchema),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
  };
}

/** Finished watches stay readable for an hour past their deadline. */
const retentionMinutes = 60;

/**
 * Connects Forgejo with a signal that stays live through the whole watch operation.
 * @param config Deployment configuration.
 * @param user Admitted identity.
 * @param connect Optional connection override.
 * @returns A connection scoped to the watch request, opened only if needed.
 */
export const watchConnection = Effect.fnUntraced(function* (
  config: McpConfig,
  user: AuthenticatedUser,
  connect: typeof connectForgejo | undefined,
) {
  const signal = yield* Effect.abortSignal;
  return yield* Effect.tryPromise(() => connectAuthenticated(config, user, signal, connect));
});

/**
 * Binds watch creation, polling, and cancellation to the admitted identity.
 * @param tasks Durable storage opened by the application.
 * @param user Admitted identity.
 * @param connection Lazy Forgejo connection for an observation.
 * @returns Effect operations shared by both protocol adapters.
 */
export function createWatchTasks(
  tasks: TaskStore,
  user: AuthenticatedUser,
  connection: Effect.Effect<ForgejoClient, unknown, Scope.Scope>,
) {
  const owner: TaskOwner = { identityId: user.identity.id, clientId: user.clientId };
  const pollWatch = Effect.fn("watch.poll")(function* (
    task: TaskRecord,
  ): Effect.fn.Return<TaskProgress, unknown, Scope.Scope> {
    const payload = task.payload as WatchPayload;
    // A failed reading is retried only on the next poll, until the deadline ends the watch.
    const retry = (statusMessage: string): TaskProgress =>
      Date.now() >= task.deadline
        ? { status: "completed", result: toolResult(unobservedTimeout(payload), false) }
        : { status: "working", statusMessage };
    const read = Effect.gen(function* () {
      const client = yield* connection;
      const observed = yield* observeWatch(client, payload, payload.sha, {
        createdAt: task.createdAt,
        deadline: task.deadline,
        now: Date.now(),
      });
      return yield* Effect.try((): TaskProgress => {
        if ("error" in observed)
          // Only a definitive answer ends the watch; anything else is retried on the next poll.
          return observed.error.error?.code === "repository.not_found"
            ? { status: "completed", result: toolResult(observed.error, true) }
            : retry(observed.error.error?.message ?? "Forgejo request failed");
        if (observed.evaluation.terminal)
          return { status: "completed", result: toolResult(observed.evaluation.result, false) };
        // Keep the latest reading so a deadline that Forgejo cannot answer still reports it.
        tasks.update(owner, task.id, { ...payload, last: observed.evaluation.snapshot });
        return { status: "working", statusMessage: observed.evaluation.statusMessage };
      });
    });
    return yield* read.pipe(
      Effect.catch(() => Effect.try(() => retry("Could not reach Forgejo; retrying"))),
    );
  });
  const watch = Effect.fn("watch.create")(function* (
    args: Record<string, unknown>,
    negotiated: boolean,
  ) {
    if (!negotiated) return yield* Effect.fail(tasksRequired());
    const parsed = decodeCommandInput(watchPrSchema, args);
    if (!parsed.success) return toolFailure("Invalid tool arguments");
    const now = Date.now(),
      deadline = now + parsed.data.timeoutMinutes * minute;
    const create = Effect.gen(function* () {
      const client = yield* connection;
      const observed = yield* observeWatch(client, parsed.data, undefined, {
        createdAt: now,
        deadline,
        now,
      });
      return yield* Effect.try(() => {
        if ("error" in observed) return toolResult(observed.error, true);
        if (observed.evaluation.terminal) return toolResult(observed.evaluation.result, false);
        const task = tasks.create(owner, {
          payload: { ...parsed.data, sha: observed.sha } satisfies WatchPayload,
          deadline,
          ttlMs: (parsed.data.timeoutMinutes + retentionMinutes) * minute,
          now,
        });
        return createTaskResult(task);
      });
    });
    return yield* create.pipe(Effect.catch(() => Effect.succeed(failedRequest)));
  });
  return { watch, ...taskOperations(tasks, owner, pollWatch) };
}

/**
 * Standard Effect tool handlers used behind the SDK's compatibility framing.
 */
export type LegacyToolHandlers = {
  list(declaresTasks: boolean): Promise<{ tools: Tool[] }>;
  call(name: string, args: Record<string, unknown>): Promise<CallToolResult>;
};

/**
 * Optional dependencies for the per-request SDK compatibility server.
 */
export type McpServerOptions = {
  /** Overrides the shared Forgejo connection. */
  connect?: typeof connectForgejo | undefined;
  /** Delegates standard tool discovery and calls to Effect when installed by the HTTP app. */
  legacyTools?: LegacyToolHandlers | undefined;
  /** Enables the tasks extension and watch_pr; without it neither is offered. */
  tasks?: TaskStore | undefined;
};

/**
 * Creates a fresh SDK server per compatibility request from the shared command catalog.
 * @param config Deployment configuration and policy.
 * @param user The admitted request identity and Forgejo credential.
 * @param signal Cancellation for the current HTTP request.
 * @param options Optional connection override, Task store, and Effect tool delegate.
 * @returns A server ready to connect to an SDK transport.
 */
export function createMcpServer(
  config: McpConfig,
  user: AuthenticatedUser,
  signal: AbortSignal,
  { connect, tasks, legacyTools }: McpServerOptions = {},
): Server {
  const server = new Server(
    { name: "forgejo", version: packageJson.version },
    {
      capabilities: tasks ? { tools: {}, extensions: { [TASKS_EXTENSION]: {} } } : { tools: {} },
    },
  );
  let client: Promise<ForgejoClient> | undefined;
  const connected = () => (client ??= connectAuthenticated(config, user, signal, connect));
  const watches = tasks && createWatchTasks(tasks, user, watchConnection(config, user, connect));
  const tools = legacyTools ? [] : standardTools(config);
  server.setRequestHandler("tools/list", async (_request, ctx) => {
    const negotiated = declaresTasks(ctx);
    if (legacyTools) return legacyTools.list(negotiated);
    return {
      tools: [
        ...tools.map(({ tool }) => tool),
        ...(tasks && negotiated ? [watchDescriptor(config)] : []),
      ],
    };
  });
  if (watches) registerTaskHandlers(server, watches, signal);
  server.setRequestHandler("tools/call", async (request, ctx) => {
    if (watches && request.params.name === watchPrName) {
      return Effect.runPromise(
        Effect.scoped(watches.watch(request.params.arguments ?? {}, declaresTasks(ctx))),
        { signal },
      );
    }
    if (legacyTools) return legacyTools.call(request.params.name, request.params.arguments ?? {});
    const entry = tools.find(({ tool }) => tool.name === request.params.name);
    return Effect.runPromise(
      callStandardTool(config, user, connected, entry, request.params.arguments ?? {}),
    );
  });
  return server;
}
