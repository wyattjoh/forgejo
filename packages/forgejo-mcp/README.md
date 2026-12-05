# Forgejo HTTP MCP

Run `bun run mcp` at the workspace root after configuring [.env.example](../../.env.example).
The server exposes stateless Streamable HTTP with JSON responses at `/mcp` and a minimal
`/healthz` endpoint. It uses the MCP TypeScript SDK's Web Standard HTTP transport on Bun.

The OAuth broker exposes protected-resource metadata and authorization-server metadata,
`/oauth/register`, `/oauth/authorize`, `/oauth/consent`, `/oauth/callback`, `/oauth/token`, and
`/oauth/revoke`. Forgejo provides the native user login and account authorization. The broker
provides MCP resource tokens and manages Forgejo token refresh server-side.

MCP access tokens expire after one hour. Refresh tokens rotate on every exchange and expire
after 30 days. Reusing a consumed refresh token invalidates its entire grant.
Authorization codes expire after one minute and are consumed atomically. Pending
browser login state expires after five minutes. All persisted OAuth state is encrypted with
AES-256-GCM; presented MCP tokens and codes are indexed by their hashes. Revoking a token removes
the associated grant and invalidates its other access and refresh tokens.

The SDK transport is stateless, but authorization needs persistent storage. This implementation
supports **one server process with its SQLite volume**. Run one replica. Multiple replicas require
a shared store and a distributed lock around Forgejo's rotating refresh-token exchange.

Read tools are always available to authorized clients. Writes require `MCP_READ_ONLY=false` and
the client's `forgejo:write` scope. Schemas derive from the core catalog; strict HTTP schemas
exclude local filesystem and host-selector fields. Full catalog refinements still run in core.
Tool responses include both JSON text and `structuredContent` with the shared `CommandOutcome`.

Five read-only exploration tools sit outside the core catalog: `repo_branches`, `repo_tags`,
`repo_ls` (one directory), `repo_tree` (recursive listing, paged up to 1000 entries), and
`repo_file` (UTF-8 text in line ranges, up to 2000 lines or 256 KiB per call; binary files report
metadata only). They issue GET requests through the core `api` command, so they share its
advertised-contract checks and bounded reads. `ref` defaults to the default branch.

`watch_pr { repo: "owner/repo", pr, failFast?, timeoutMinutes?, requiredOnly? }` watches a pull
request's CI as an MCP Task (extension `io.modelcontextprotocol/tasks`, protocol 2026-07-28). It
is listed only to requests whose `_meta` client capabilities declare that extension; a call or a
`tasks/get`/`tasks/cancel` without it fails with JSON-RPC error -32021 naming the required
capability. Older clients, including 2025-11-25 sessions, never see it. It is read-only, so it is
available in read-only mode. `timeoutMinutes` is 1 to 120 and defaults to 30.

The call pins the pull request's head commit and evaluates its combined commit status once. When
every status has already finished, it answers with a plain tool result. Otherwise it stores a task
and answers with `resultType: "task"`, `status: "working"`, `pollIntervalMs: 10000` and
`ttlMs` of `timeoutMinutes` plus 60 minutes. Each `tasks/get` re-reads the commit status with the
caller's current Forgejo token; there is no webhook or background worker. A working task carries
a progress `statusMessage`; a completed one carries the tool result in `result`.

The considered checks are every status, or with `requiredOnly` the base branch protection's
required status contexts, matched as globs the way Forgejo's merge check does. These are read
from the base branch, so any repository reader can use `requiredOnly`. A required context with no
status yet counts as pending. When the base branch has no status check protection,
`requiredOnly` answers `success` at once with `required: []` and every status listed; when
checks are enforced with no listed contexts, Forgejo requires every status, so every status is
considered. Without `failFast` the watch waits for every considered check to finish; with it,
the first considered `failure` or `error` completes it. Optional checks appear in `checks` but never in `failed` or `pending`.

The completed result's `structuredContent` is `{ outcome, sha, superseded_by?, failFast,
requiredOnly, required, checks, failed, pending }`. `outcome` is one of `success`, `failure`,
`superseded`, `no_checks` or `timeout`; `checks` lists every status with `context`, `state`,
`description` and `target_url`; `failed` holds the `failure` and `error` contexts, and `pending`
the unfinished ones. A red CI is a completed result
with `isError: false`; `isError: true` means a tool problem such as an unknown pull request or
invalid input. `tasks/cancel` marks a working task cancelled.

Tasks live in an encrypted `ci_tasks` table of the OAuth database, so they survive restarts. Each
task belongs to the Forgejo identity and OAuth client that created it, so it keeps working across
access-token rotation, and another user's task ID reads as unknown (-32602).

A watch also ends without every check finishing. When the pull request's head moves past the
pinned commit, it completes as `superseded` with the new head in `superseded_by`. When no status
has reported within min(10, `timeoutMinutes`) minutes, it completes as `no_checks`. At the
deadline, `timeoutMinutes` after the call, it completes as `timeout` with the last seen checks; a
watch whose Forgejo reads keep failing until then times out with an empty `checks` list. Once a
task's `ttlMs` has passed its ID reads as unknown (-32602), and the server's minute-by-minute
maintenance deletes the row.

For a mutation, inspect `effects` and the `approve` step in `next_steps`. Repeat the identical
tool arguments with the returned grant in `_approval`. `_dry_run` previews mutation effects.
OAuth consent and command execution approval are separate decisions.

The server uses a dedicated encrypted database and rejects opening it with a different encryption
key, Forgejo host, OAuth application ID, or public issuer URL. Use a fresh database for a different
deployment. Keep the key with your deployment secrets and back it up alongside the database.

See [deployment and proxy setup](../../docs/mcp-deployment.md). Browser clients may require their
origin to be added to `MCP_ALLOWED_ORIGINS`. CLI and desktop MCP clients normally omit Origin.
