import {
  CLIENT_CAPABILITIES_META_KEY,
  MissingRequiredClientCapabilityError,
  ProtocolError,
  ProtocolErrorCode,
  type CallToolResult,
  type Server,
  type ServerContext,
} from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Hand-written server side of the 2026-07-28 tasks extension (SEP-2663). It sits behind
 * `TaskStore` so it can later give way to the SDK's own TasksExtension (typescript-sdk#2782).
 */
export const TASKS_EXTENSION = "io.modelcontextprotocol/tasks";
export const taskPollIntervalMs = 10_000;

export type TaskStatus = "working" | "completed" | "cancelled";
/** Tasks belong to a Forgejo identity through one OAuth client, not a grant, so token rotation keeps them. */
export type TaskOwner = { identityId: string; clientId: string };
export type TaskRecord = {
  id: string;
  status: TaskStatus;
  /** What the task needs to re-evaluate itself, encrypted at rest. */
  payload: Record<string, unknown>;
  /** The final CallToolResult once completed. */
  result?: CallToolResult;
  createdAt: number;
  updatedAt: number;
  deadline: number;
  ttlMs: number;
  expiresAt: number;
};
export type NewTask = {
  payload: Record<string, unknown>;
  deadline: number;
  ttlMs: number;
  now: number;
};
export type TaskChange = {
  status: Exclude<TaskStatus, "working">;
  result?: CallToolResult;
  now: number;
};
/** Durable task storage; an unknown id and another owner's id are indistinguishable. */
export interface TaskStore {
  /** Returns only once the row is durably written, so tasks/get can already resolve it. */
  create(owner: TaskOwner, task: NewTask): TaskRecord;
  get(owner: TaskOwner, id: string): TaskRecord | undefined;
  /** Moves a working task to a terminal status; answers undefined when it is not working. */
  finish(owner: TaskOwner, id: string, change: TaskChange): TaskRecord | undefined;
  /** Replaces a working task's payload, such as with its latest reading; no-op otherwise. */
  update(owner: TaskOwner, id: string, payload: Record<string, unknown>): void;
}
/** One re-evaluation of a working task: either still working with a message, or completed. */
export type TaskProgress =
  | { status: "working"; statusMessage: string }
  | { status: "completed"; result: CallToolResult };

/** Reports whether this request's `_meta` envelope declares the tasks extension. */
export function declaresTasks(ctx: ServerContext): boolean {
  // The SDK types the envelope as an empty object; its keys are the reserved `_meta` names.
  const envelope = ctx.mcpReq.envelope as Record<string, unknown> | undefined;
  const capabilities = envelope?.[CLIENT_CAPABILITIES_META_KEY] as
    | { extensions?: Record<string, unknown> }
    | undefined;
  return capabilities?.extensions?.[TASKS_EXTENSION] !== undefined;
}
/** The -32021 a request gets when only a task could answer it but it did not declare tasks. */
export function tasksRequired(): MissingRequiredClientCapabilityError {
  return new MissingRequiredClientCapabilityError(
    { requiredCapabilities: { extensions: { [TASKS_EXTENSION]: {} } } },
    "This request requires the io.modelcontextprotocol/tasks extension",
  );
}
/** The CreateTaskResult a tools/call answers with instead of a CallToolResult. */
export function createTaskResult(task: TaskRecord) {
  return { resultType: "task", ...taskFields(task) };
}

const taskParams = z.object({ taskId: z.string().min(1).max(1024) });

/** Serves tasks/get and tasks/cancel for the signed-in owner. */
export function registerTaskHandlers(
  server: Server,
  store: TaskStore,
  owner: TaskOwner,
  poll: (task: TaskRecord) => Promise<TaskProgress>,
): void {
  const find = (ctx: ServerContext, taskId: string) => {
    if (!declaresTasks(ctx)) throw tasksRequired();
    const task = store.get(owner, taskId);
    if (!task) throw unknownTask();
    return task;
  };
  server.setRequestHandler("tasks/get", { params: taskParams }, async ({ taskId }, ctx) => {
    let task = find(ctx, taskId);
    let statusMessage: string | undefined;
    if (task.status === "working") {
      const progress = await poll(task);
      // A concurrent cancel wins; report whatever the store now holds.
      if (progress.status === "working") {
        task = find(ctx, taskId);
        if (task.status === "working") statusMessage = progress.statusMessage;
      } else
        task =
          store.finish(owner, taskId, {
            status: "completed",
            result: progress.result,
            now: Date.now(),
          }) ?? find(ctx, taskId);
    }
    return {
      resultType: "complete",
      ...taskFields(task),
      ...(statusMessage ? { statusMessage } : {}),
      ...(task.status === "completed" && task.result ? { result: task.result } : {}),
    };
  });
  server.setRequestHandler("tasks/cancel", { params: taskParams }, async ({ taskId }, ctx) => {
    const task = find(ctx, taskId);
    if (!store.finish(owner, task.id, { status: "cancelled", now: Date.now() }))
      throw new ProtocolError(ProtocolErrorCode.InvalidParams, `Task is already ${task.status}`);
    return { resultType: "complete" };
  });
}

function taskFields(task: TaskRecord) {
  return {
    taskId: task.id,
    status: task.status,
    createdAt: new Date(task.createdAt).toISOString(),
    lastUpdatedAt: new Date(task.updatedAt).toISOString(),
    ttlMs: task.ttlMs,
    pollIntervalMs: taskPollIntervalMs,
  };
}
function unknownTask(): ProtocolError {
  return new ProtocolError(ProtocolErrorCode.InvalidParams, "Unknown task");
}
