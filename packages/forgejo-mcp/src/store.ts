import { Database } from "bun:sqlite";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { NewTask, TaskChange, TaskOwner, TaskRecord, TaskStatus, TaskStore } from "./tasks";

/** AES-256-GCM with the row identity as associated data, so ciphertext cannot be moved between rows. */
function seal(key: Buffer, aad: string, value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}
function unseal<T>(key: Buffer, aad: string, sealed: string): T {
  const bytes = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString(),
  ) as T;
}

/** Persistent SQLite storage for encrypted MCP tasks. */
export class TaskDatabase {
  private readonly db: Database;
  readonly tasks: TaskStore;
  constructor(path: string, encryptionKey: string) {
    const key = Buffer.from(encryptionKey, "base64");
    if (key.length !== 32)
      throw new Error("MCP_ENCRYPTION_KEY must encode exactly 32 bytes in base64");
    this.db = new Database(path, { create: true, strict: true });
    try {
      this.db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
      this.db.exec(
        "CREATE TABLE IF NOT EXISTS ci_tasks (id TEXT PRIMARY KEY, identity_id TEXT NOT NULL, client_id TEXT NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL, result TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deadline INTEGER NOT NULL, ttl_ms INTEGER NOT NULL, expires_at INTEGER NOT NULL)",
      );
      this.db.exec(
        "CREATE TABLE IF NOT EXISTS task_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
      );
      const marker = this.db
        .query<{ value: string }, []>("SELECT value FROM task_metadata WHERE key = 'key-check'")
        .get();
      if (marker) {
        unseal(key, "metadata:key-check", marker.value);
      } else {
        // Fail on the wrong key before writing to an existing task database.
        const task = this.db
          .query<{ id: string; identity_id: string; client_id: string; payload: string }, []>(
            "SELECT id, identity_id, client_id, payload FROM ci_tasks LIMIT 1",
          )
          .get();
        if (task)
          unseal(
            key,
            aad("payload", task.id, { identityId: task.identity_id, clientId: task.client_id }),
            task.payload,
          );
        this.db
          .query("INSERT OR IGNORE INTO task_metadata VALUES ('key-check', ?)")
          .run(seal(key, "metadata:key-check", { ok: true }));
      }
      this.tasks = new SqliteTaskStore(this.db, key);
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  prune(): void {
    this.db.query("DELETE FROM ci_tasks WHERE expires_at <= ?").run(Date.now());
  }
  close(): void {
    this.db.close();
  }
}

type TaskRow = {
  id: string;
  payload: string;
  status: TaskStatus;
  result: string | null;
  created_at: number;
  updated_at: number;
  deadline: number;
  ttl_ms: number;
  expires_at: number;
};

/** The `ci_tasks` table: payload and result are encrypted and bound to the task id and its owner. */
class SqliteTaskStore implements TaskStore {
  constructor(
    private readonly db: Database,
    private readonly key: Buffer,
  ) {}
  create(owner: TaskOwner, task: NewTask): TaskRecord {
    const id = randomBytes(16).toString("base64url");
    this.db
      .query(
        "INSERT INTO ci_tasks (id, identity_id, client_id, payload, status, result, created_at, updated_at, deadline, ttl_ms, expires_at) VALUES (?, ?, ?, ?, 'working', NULL, ?, ?, ?, ?, ?)",
      )
      .run(
        id,
        owner.identityId,
        owner.clientId,
        seal(this.key, aad("payload", id, owner), task.payload),
        task.now,
        task.now,
        task.deadline,
        task.ttlMs,
        task.now + task.ttlMs,
      );
    return this.get(owner, id)!;
  }
  get(owner: TaskOwner, id: string): TaskRecord | undefined {
    const row = this.db
      .query<TaskRow, [string, string, string, number]>(
        "SELECT * FROM ci_tasks WHERE id = ? AND identity_id = ? AND client_id = ? AND expires_at > ?",
      )
      .get(id, owner.identityId, owner.clientId, Date.now());
    if (!row) return undefined;
    return {
      id: row.id,
      status: row.status,
      payload: unseal(this.key, aad("payload", id, owner), row.payload),
      ...(row.result ? { result: unseal(this.key, aad("result", id, owner), row.result) } : {}),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deadline: row.deadline,
      ttlMs: row.ttl_ms,
      expiresAt: row.expires_at,
    };
  }
  update(owner: TaskOwner, id: string, payload: Record<string, unknown>): void {
    this.db
      .query(
        "UPDATE ci_tasks SET payload = ? WHERE id = ? AND identity_id = ? AND client_id = ? AND status = 'working'",
      )
      .run(
        seal(this.key, aad("payload", id, owner), payload),
        id,
        owner.identityId,
        owner.clientId,
      );
  }
  finish(owner: TaskOwner, id: string, change: TaskChange): TaskRecord | undefined {
    const updated = this.db
      .query(
        "UPDATE ci_tasks SET status = ?, result = ?, updated_at = ? WHERE id = ? AND identity_id = ? AND client_id = ? AND status = 'working' AND expires_at > ?",
      )
      .run(
        change.status,
        change.result ? seal(this.key, aad("result", id, owner), change.result) : null,
        change.now,
        id,
        owner.identityId,
        owner.clientId,
        change.now,
      );
    return updated.changes ? this.get(owner, id) : undefined;
  }
}
const aad = (field: string, id: string, owner: TaskOwner) =>
  `ci_tasks:${field}:${id}:${owner.identityId}:${owner.clientId}`;
