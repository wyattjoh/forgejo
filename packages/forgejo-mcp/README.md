# Forgejo HTTP MCP

Run `bun run mcp` at the workspace root after configuring [.env.example](../../.env.example).
The server exposes stateless Streamable HTTP with JSON responses at `/mcp` and a minimal
`/healthz` endpoint. It uses the MCP TypeScript SDK's Web Standard HTTP transport on Bun.

The server is an OAuth 2.0 protected resource; Clerk is its authorization server. It serves only
RFC 9728 metadata at `/.well-known/oauth-protected-resource` (and `…/mcp`), naming the Clerk
Frontend API. Clients register with and log in to Clerk, requesting the resource
`MCP_PUBLIC_URL/mcp`.

Each request is authenticated in three steps:

1. The client's access token is verified offline against Clerk's JWKS: RS256, `typ: at+jwt`, the
   Clerk issuer, this server's resource as audience, and a `forgejo:read` scope.
2. Forgejo exchanges it at `/login/oauth/access_token` (RFC 8693 with the patched grant's
   `auth_source` extension, authenticated as this server's confidential Forgejo application) for
   a Forgejo access token of at most five minutes, with no refresh token. The requested Forgejo
   scopes come from `forgejoScopes`: `forgejo:read` maps to
   `read:repository read:issue read:user read:organization`, and `forgejo:write` adds
   `write:repository write:issue`. Exchanged tokens are cached in memory per
   client token and scope set until 30 seconds before expiry, and concurrent exchanges are
   deduplicated. Exchanges are limited to 60 per user per minute.
3. The exchanged token resolves the Forgejo account through `/api/v1/user`, and
   `MCP_ALLOWED_USERS` is checked on every request.

The server does not write new OAuth state or access tokens to disk. CI tasks use encrypted SQLite
storage. Forgejo must run token-exchange patch v3 or later (see
[deployment](../../docs/mcp-deployment.md#exchange-errors)). Forgejo's exchange policy for the
Clerk auth source must verify Clerk access JWTs
(`access_token_format = "jwt"`) with this server's resource as `access_audience`, accept any Clerk
client (`access_any_client = true`), and permit the scopes above. Each user's Clerk account must be
linked in Forgejo.

Responses: no token, 401 with a `resource_metadata` and `scope` challenge; an invalid or expired
token, 401 `invalid_token`; a missing scope, 403 `insufficient_scope` naming the scopes to request;
a user who is not allowed or not linked, a plain 403; a Forgejo exchange answering 5xx or
`temporarily_unavailable` (including an issuer or source outage behind it), 503 with Forgejo's
`Retry-After` and no challenge; a Clerk JWKS outage, 503 with `Retry-After: 30` and no challenge;
a misconfigured exchange or an exchange error it does not recognise, 500.
See the [deployment guide](../../docs/mcp-deployment.md) for the offline revocation window.

Read tools need `forgejo:read`. Mutation tools are listed only when `MCP_READ_ONLY=false`. Calling
one without `forgejo:write` gets the step-up challenge before dispatch. `repo create` and `repo delete` are not exposed, because they need Forgejo's
`write:user` or `write:organization` scope, which also allows adding SSH keys and OAuth apps.
Schemas derive from the core catalog; strict HTTP schemas exclude local filesystem and
host-selector fields. Tool responses include both JSON text and `structuredContent` with the
shared `CommandOutcome`.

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
the first considered `failure` or `error` completes it. Optional checks appear in `checks` but
never in `failed` or `pending`.

The completed result's `structuredContent` is `{ outcome, sha, superseded_by?, failFast,
requiredOnly, required, checks, failed, pending }`. `outcome` is one of `success`, `failure`,
`superseded`, `no_checks` or `timeout`; `checks` lists every status with `context`, `state`,
`description` and `target_url`; `failed` holds the `failure` and `error` contexts, and `pending`
the unfinished ones. A red CI is a completed result with `isError: false`; `isError: true` means
a tool problem such as an unknown pull request or invalid input.
`tasks/cancel` marks a working task cancelled.

Tasks live in an encrypted `ci_tasks` table in the task database, so they survive restarts. Each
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
Grants are signed with `MCP_APPROVAL_KEY` and bound to the Clerk user and MCP client. OAuth
consent and command execution approval are separate decisions.

See [deployment and proxy setup](../../docs/mcp-deployment.md). Browser clients may require their
origin to be added to `MCP_ALLOWED_ORIGINS`. CLI and desktop MCP clients normally omit Origin.

## Events

With `FORGEJO_WEBHOOK_SECRET` set, the server receives Forgejo webhooks at `/webhooks/forgejo` and
offers them through the MCP Events extension (`io.modelcontextprotocol/events`, protocol 2026-07-28)
by poll and push. Webhook delivery to clients is not offered.

| Event                           | Arguments                               | Sent when                                                                |
| ------------------------------- | --------------------------------------- | ------------------------------------------------------------------------ |
| `workflow_run.status_changed`   | `repo`, `pr?`, `workflow?`, `statuses?` | A run reaches one of `statuses`                                          |
| `pull_request.checks_completed` | `repo`, `pr`                            | Every status on the pull request's head commit has finished              |
| `pull_request.closed`           | `repo`, `pr?`                           | A pull request is merged (`merged: true`) or closed without merging      |
| `pull_request.review_submitted` | `repo`, `pr?`                           | A review approves, requests changes or comments                          |
| `pull_request.activity`         | `repo`, `pr`                            | A run finishes, a review or comment is added, or the pull request closes |

`pull_request.activity` is the one subscription for following a pull request. Its `type` tells the
events apart, and the other fields depend on it:

- `workflow_run`: one CI run finished, as in `workflow_run.status_changed`. Runs of a push to the
  pull request's branch are included when they ran on its current head commit. For one overall result,
  subscribe to `pull_request.checks_completed`. Runs are left out when the caller cannot read the
  repository's Actions.
- `review`: as in `pull_request.review_submitted`, with `state` `approved`, `changes_requested` or
  `commented`. Comments on the diff arrive as one review; Forgejo does not send their text or a review
  id, so read the pull request's reviews for them.
- `comment`: a comment or a reply in a review thread was added. Edits and deletions are not sent.
- `closed`: as in `pull_request.closed`.

Reviews and comments carry the `author` and up to 2000 characters of `body`, with `body_truncated`
set when there was more.

`statuses` defaults to `success`, `failure`, `cancelled` and `skipped`; `waiting`, `blocked` and
`running` can be asked for. `pr` on `workflow_run.status_changed` matches runs that a pull request
event triggered, not runs of a push to its branch.

`pull_request.checks_completed` has `outcome` `success` or `failure`, and `failed` naming the failed
checks. As in `watch_pr`, a cancelled run counts as a failure, because Forgejo records it as one. The
checks are read with the subscriber's token whenever a Forgejo Actions run for that commit finishes,
so a status that an external CI system reports last does not trigger it.

Every delivery's `X-Forgejo-Signature` is verified. Subscribing requires that the caller's own Forgejo
account can read the repository and its runs or pull requests; this is checked again at least every
minute, and losing access terminates the subscription. A stream closes when the caller's access token
expires, and the client resumes from its cursor. Events are kept for 24 hours; a cursor older than
that is answered with `truncated: true`. Titles, branch names, reviews and comments in payloads are
written by contributors, so treat them as untrusted input.
