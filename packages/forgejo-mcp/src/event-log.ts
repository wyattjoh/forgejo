/** What a stored event is about; each kind feeds one or more MCP event types. */
export type ForgejoEventKind =
  | "workflow_run"
  | "pull_request_closed"
  | "pull_request_review"
  | "pull_request_comment";

/** One Forgejo webhook delivery reduced to what subscribers may filter on and receive. */
export type ForgejoEvent = {
  /** Derived from the signed body, so a redelivered webhook is stored once. */
  id: string;
  kind: ForgejoEventKind;
  repoId: number;
  /** The pull request the event belongs to; null for runs no pull request triggered. */
  pr: number | null;
  /** The commit whose statuses a run reports to. */
  sha: string | null;
  workflow: string | null;
  status: string | null;
  /** ISO 8601 time the event happened, as Forgejo reports it. */
  occurredAt: string;
  /** The payload delivered to subscribers, encrypted at rest. */
  data: Record<string, unknown>;
};
export type StoredEvent = ForgejoEvent & { seq: number; receivedAt: number };
export type EventFilter = {
  kinds: readonly ForgejoEventKind[];
  repoId: number;
  after: number;
  limit: number;
  pr?: number | undefined;
  /** With `pr`, also keeps runs no pull request triggered, for the caller to match by commit. */
  unattributed?: boolean | undefined;
  workflow?: string | undefined;
  /** Only runs carry a status; events of other kinds are kept. */
  statuses?: readonly string[] | undefined;
};
/** Where a subscription resumes, and the newest position it can move to. */
export type EventPosition = {
  after: number;
  head: number;
  /** The cursor pointed at events that have been pruned, or into another database. */
  truncated: boolean;
};

/** Durable, ordered storage of received events, so subscribers can resume from a cursor. */
export interface EventLog {
  /** Stores an event; answers false when it was already stored. */
  append(event: ForgejoEvent, now?: number): boolean;
  read(filter: EventFilter): StoredEvent[];
  /** Resolves a cursor; null means "start from now". */
  locate(cursor: string | null): EventPosition;
  /** The opaque cursor that resumes after `seq`. */
  cursor(seq: number): string;
}
