import type { CommandOutcome, ForgejoClient } from "@wyattjoh/forgejo";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { Effect } from "effect";
import type { z } from "zod";
import { authored as a, repositorySelector } from "@wyattjoh/forgejo/internal/authored-input";

/** The repository selector shared by MCP exploration and watches. */
export const selector = repositorySelector.describe("Repository as owner/name");
const ref = a
  .text({ min: 1 })
  .optional()
  .describe("Branch, tag, or commit SHA; defaults to the repository's default branch");
const page = a.number({ integer: true, positive: true, max: 1000 }).default(1);
const limit = a.number({ integer: true, positive: true, max: 100 }).default(30);
/** Lines and bytes one repo_file call returns, so a large file is read in ranges. */
const fileLineLimit = 2000;
const fileByteLimit = 256 * 1024;
type Input = Record<string, unknown>;
type Answer = { outcome: CommandOutcome; body: unknown };

/** A read-only MCP tool over repository files that has no counterpart in the core catalog. */
export type ExploreTool = {
  name: string;
  command: string;
  description: string;
  schema: z.ZodObject;
  run(client: ForgejoClient, input: Input): Effect.Effect<CommandOutcome, unknown>;
};

/**
 * Repository exploration tools. Each one issues GET requests through the core `api` command, so
 * advertised-contract checks, bounded reads, and the outcome envelope stay shared with the catalog.
 */
export function exploreTools(): ExploreTool[] {
  return [
    {
      name: "repo_branches",
      command: "repo branches",
      description: "List a repository's branches and their head commits",
      schema: a.object({ repo: selector, page, limit }),
      run: Effect.fnUntraced(function* (client: ForgejoClient, input: Input) {
        const repo = String(input.repo);
        const answer = yield* getEffect(
          client,
          "repo branches",
          `${repoPath(repo)}/branches?${paging(input)}`,
        );
        if (answer.outcome.status === "error") return answer.outcome;
        return success(
          "repo branches",
          answer.outcome,
          { repository: repo },
          {
            items: array(answer.body).map((item) => ({
              name: field(item, "name"),
              commit_sha: field(field(item, "commit"), "id"),
              protected: field(item, "protected") === true,
            })),
            page: input.page,
            limit: input.limit,
          },
        );
      }, Effect.catchDefect(Effect.fail)),
    },
    {
      name: "repo_tags",
      command: "repo tags",
      description: "List a repository's tags and the commits they point at",
      schema: a.object({ repo: selector, page, limit }),
      run: Effect.fnUntraced(function* (client: ForgejoClient, input: Input) {
        const repo = String(input.repo);
        const answer = yield* getEffect(
          client,
          "repo tags",
          `${repoPath(repo)}/tags?${paging(input)}`,
        );
        if (answer.outcome.status === "error") return answer.outcome;
        return success(
          "repo tags",
          answer.outcome,
          { repository: repo },
          {
            items: array(answer.body).map((item) => ({
              name: field(item, "name"),
              commit_sha: field(field(item, "commit"), "sha"),
              message: field(item, "message") || null,
            })),
            page: input.page,
            limit: input.limit,
          },
        );
      }, Effect.catchDefect(Effect.fail)),
    },
    {
      name: "repo_ls",
      command: "repo ls",
      description: "List the entries of one directory in a repository at a ref",
      schema: a.object({
        repo: selector,
        path: a.text().default("").describe("Directory path; empty for the repository root"),
        ref,
      }),
      run: Effect.fnUntraced(function* (client: ForgejoClient, input: Input) {
        const repo = String(input.repo);
        const path = normalizePath(String(input.path));
        if (path === undefined) return invalidPath("repo ls", input.path);
        const answer = yield* getEffect(client, "repo ls", contentsPath(repo, path, input.ref));
        if (answer.outcome.status === "error") return answer.outcome;
        if (!Array.isArray(answer.body))
          return failure(
            "repo ls",
            answer.outcome,
            "repository.not_a_directory",
            "Path is not a directory; read it with repo_file",
            { path },
          );
        return success("repo ls", answer.outcome, context(repo, input.ref), {
          path,
          entries: answer.body.map(entry),
        });
      }, Effect.catchDefect(Effect.fail)),
    },
    {
      name: "repo_tree",
      command: "repo tree",
      description: "List every file beneath a directory of a repository at a ref, recursively",
      schema: a.object({
        repo: selector,
        path: a.text().default("").describe("Directory to list beneath; empty for the root"),
        ref,
        page,
        limit: a.number({ integer: true, positive: true, max: 1000 }).default(1000),
      }),
      run: Effect.fnUntraced(function* (client: ForgejoClient, input: Input) {
        const repo = String(input.repo);
        const path = normalizePath(String(input.path));
        if (path === undefined) return invalidPath("repo tree", input.path);
        const resolved = yield* treeSha(client, repo, path, input.ref);
        if ("status" in resolved) return resolved;
        const query = new URLSearchParams({
          recursive: "true",
          page: String(input.page),
          per_page: String(input.limit),
        });
        const answer = yield* getEffect(
          client,
          "repo tree",
          `${repoPath(repo)}/git/trees/${encodeURIComponent(resolved.sha)}?${query}`,
        );
        if (answer.outcome.status === "error") return answer.outcome;
        const total = Number(field(answer.body, "total_count")) || 0;
        const prefix = path ? `${path}/` : "";
        return success("repo tree", answer.outcome, context(repo, resolved.ref), {
          path,
          sha: resolved.sha,
          entries: array(field(answer.body, "tree")).map((item) => ({
            path: `${prefix}${field(item, "path")}`,
            type: treeType(item),
            ...(field(item, "type") === "blob" ? { size: field(item, "size") } : {}),
          })),
          page: input.page,
          limit: input.limit,
          total_count: total,
          has_more: Number(input.page) * Number(input.limit) < total,
        });
      }, Effect.catchDefect(Effect.fail)),
    },
    {
      name: "repo_file",
      command: "repo file",
      description: `Read one file in a repository at a ref as UTF-8 text, at most ${fileLineLimit} lines per call`,
      schema: a.object({
        repo: selector,
        path: a.text({ min: 1 }).describe("File path within the repository"),
        ref,
        start_line: a
          .number({ integer: true, positive: true })
          .optional()
          .describe("First line to return, from 1"),
        end_line: a
          .number({ integer: true, positive: true })
          .optional()
          .describe("Last line to return, inclusive"),
      }),
      run: Effect.fnUntraced(function* (client: ForgejoClient, input: Input) {
        const repo = String(input.repo);
        const path = normalizePath(String(input.path));
        if (!path) return invalidPath("repo file", input.path);
        const start = Number(input.start_line ?? 1);
        const end = input.end_line === undefined ? undefined : Number(input.end_line);
        if (end !== undefined && end < start)
          return failure(
            "repo file",
            null,
            "input.invalid",
            "end_line must not precede start_line",
            {
              start_line: start,
              end_line: end,
            },
          );
        const answer = yield* getEffect(client, "repo file", contentsPath(repo, path, input.ref));
        if (answer.outcome.status === "error") return answer.outcome;
        if (Array.isArray(answer.body))
          return failure(
            "repo file",
            answer.outcome,
            "repository.not_a_file",
            "Path is a directory; list it with repo_ls",
            { path },
          );
        const file = entry(answer.body);
        if (file.type !== "file")
          return success("repo file", answer.outcome, context(repo, input.ref), file);
        const encoded = field(answer.body, "content");
        if (typeof encoded !== "string")
          return failure(
            "repo file",
            answer.outcome,
            "repository.content_unavailable",
            "The Host returned no content for this file",
            { path },
          );
        const text = utf8(Buffer.from(encoded, "base64"));
        if (text === undefined)
          return success("repo file", answer.outcome, context(repo, input.ref), {
            ...file,
            binary: true,
          });
        return success("repo file", answer.outcome, context(repo, input.ref), {
          ...file,
          binary: false,
          ...lineRange(text, start, end),
        });
      }, Effect.catchDefect(Effect.fail)),
    },
  ];
}

/** Issues one GET through the core `api` command and turns an unhappy status into an error. */
export function get(client: ForgejoClient, command: string, endpoint: string): Promise<Answer> {
  return Effect.runPromise(getEffect(client, command, endpoint));
}

/**
 * Issues one Forgejo GET using the core client's compatibility API.
 * @param client Authenticated client tied to the operation's abort signal.
 * @param command Tool name used in failures.
 * @param endpoint Forgejo API path to read.
 * @returns The normalized command outcome and response body.
 */
export const getEffect = Effect.fnUntraced(function* (
  client: ForgejoClient,
  command: string,
  endpoint: string,
) {
  const outcome = yield* Effect.tryPromise({
    try: () => client.invoke("api", { endpoint }),
    catch: (error) => error,
  });
  return yield* Effect.try({
    try: () => normalizeAnswer(command, outcome),
    catch: (error) => error,
  });
});

function normalizeAnswer(command: string, outcome: CommandOutcome): Answer {
  if (outcome.status === "error") return { outcome: { ...outcome, command }, body: undefined };
  const status = Number(outcome.result?.status);
  const body = outcome.result?.body;
  if (status >= 200 && status < 300) return { outcome, body };
  const message = field(body, "message");
  return {
    outcome: failure(
      command,
      outcome,
      status === 404 ? "repository.not_found" : "repository.request_failed",
      typeof message === "string" && message ? message : `The Host answered ${status}`,
      { status },
    ),
    body: undefined,
  };
}
/** Resolves the tree object to list: the ref itself at the root, otherwise the directory's sha. */
const treeSha = Effect.fnUntraced(function* (
  client: ForgejoClient,
  repo: string,
  path: string,
  requested: unknown,
): Effect.fn.Return<{ sha: string; ref: string } | CommandOutcome, unknown> {
  let ref = typeof requested === "string" ? requested : undefined;
  if (!ref) {
    const answer = yield* getEffect(client, "repo tree", repoPath(repo));
    if (answer.outcome.status === "error") return answer.outcome;
    ref = String(field(answer.body, "default_branch") ?? "");
    if (!ref)
      return failure(
        "repo tree",
        answer.outcome,
        "repository.empty",
        "Repository has no default branch",
        {},
      );
  }
  if (!path) return { sha: ref, ref };
  const slash = path.lastIndexOf("/");
  const parent = slash === -1 ? "" : path.slice(0, slash);
  const answer = yield* getEffect(client, "repo tree", contentsPath(repo, parent, ref));
  if (answer.outcome.status === "error") return answer.outcome;
  const match = array(answer.body).find((item) => field(item, "path") === path);
  if (!match)
    return failure(
      "repo tree",
      answer.outcome,
      "repository.not_found",
      "Path does not exist at this ref",
      { path },
    );
  if (field(match, "type") !== "dir")
    return failure(
      "repo tree",
      answer.outcome,
      "repository.not_a_directory",
      "Path is not a directory; read it with repo_file",
      { path },
    );
  return { sha: String(field(match, "sha")), ref };
});
/** Selects a window of lines, stopping early at the per-call line and byte bounds. */
function lineRange(text: string, start: number, end: number | undefined) {
  const lines = text.split("\n");
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  const last = Math.min(end ?? lines.length, lines.length);
  const selected: string[] = [];
  let bytes = 0;
  for (let index = start - 1; index < last && selected.length < fileLineLimit; index++) {
    const line = lines[index] ?? "";
    bytes += Buffer.byteLength(line) + 1;
    if (bytes > fileByteLimit && selected.length) break;
    selected.push(line);
  }
  const shown = start - 1 + selected.length;
  const truncated = shown < last;
  return {
    total_lines: lines.length,
    start_line: start,
    end_line: shown,
    truncated,
    ...(truncated ? { next_start_line: shown + 1 } : {}),
    content: selected.join("\n"),
  };
}
/** Decodes text, refusing content with NUL bytes or invalid UTF-8 as binary. */
function utf8(bytes: Uint8Array): string | undefined {
  if (bytes.subarray(0, 8000).includes(0)) return undefined;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}
function entry(value: unknown): Record<string, unknown> {
  const type = field(value, "type");
  return {
    name: field(value, "name"),
    path: field(value, "path"),
    type,
    size: field(value, "size"),
    sha: field(value, "sha"),
    ...(type === "symlink" ? { target: field(value, "target") } : {}),
    ...(type === "submodule" ? { submodule_git_url: field(value, "submodule_git_url") } : {}),
  };
}
function treeType(item: unknown): string {
  const mode = field(item, "mode");
  if (mode === "120000") return "symlink";
  const type = field(item, "type");
  return type === "tree" ? "dir" : type === "commit" ? "submodule" : "file";
}
/** Trims surrounding slashes; rejects traversal and empty segments. */
function normalizePath(path: string): string | undefined {
  const trimmed = path.replace(/^\/+|\/+$/g, "");
  if (!trimmed) return "";
  const parts = trimmed.split("/");
  return parts.some((part) => !part || part === "." || part === "..") ? undefined : trimmed;
}
function invalidPath(command: string, path: unknown): CommandOutcome {
  return failure(command, null, "input.invalid", "Path must be relative without . or .. segments", {
    path,
  });
}
export function repoPath(repo: string): string {
  const [owner = "", name = ""] = repo.split("/");
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
}
function contentsPath(repo: string, path: string, ref: unknown): string {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const query = typeof ref === "string" ? `?${new URLSearchParams({ ref })}` : "";
  return `${repoPath(repo)}/contents${encoded ? `/${encoded}` : ""}${query}`;
}
function paging(input: Input): URLSearchParams {
  return new URLSearchParams({ page: String(input.page), limit: String(input.limit) });
}
function context(repo: string, ref: unknown): Record<string, unknown> {
  return { repository: repo, ...(typeof ref === "string" ? { ref } : {}) };
}
export function field(value: unknown, key: string): unknown {
  return value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
}
export function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function success(
  command: string,
  base: CommandOutcome,
  extra: Record<string, unknown>,
  result: Record<string, unknown>,
): CommandOutcome {
  return { ...base, command, result, context: { ...base.context, ...extra } };
}
/** The CallToolResult envelope every tool answers with: JSON text plus structuredContent. */
export function toolResult(value: object, isError: boolean) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value) }],
    structuredContent: value as Record<string, unknown>,
    isError,
  } satisfies CallToolResult;
}
export function failure(
  command: string,
  base: CommandOutcome | null,
  code: string,
  message: string,
  details: Record<string, unknown>,
): CommandOutcome {
  return {
    schema_version: 1,
    request_id: base?.request_id ?? null,
    command,
    status: "error",
    result: null,
    error: { code, message, details },
    context: base?.context ?? {},
    effects: [],
    diagnostics: base?.diagnostics ?? [],
    next_steps: [],
  };
}
