# Deploying the HTTP MCP server

Configure Clerk and Forgejo as described in the README. Clerk needs the `forgejo:read` and
`forgejo:write` scopes and "Include Audience" enabled, so client tokens carry
`https://YOUR-MCP-HOST/mcp` as their audience. Forgejo performs the token exchange and must run
the token-exchange patch. In Forgejo, set up:

- a Clerk OIDC auth source, to which each user links their Clerk account;
- a confidential OAuth application for this server, the exchange caller;
- a token-exchange policy for that source and caller with `access_token_format = "jwt"`,
  `access_audience = "https://YOUR-MCP-HOST/mcp"`, `access_any_client = true` (MCP clients register
  dynamically, so each has its own Clerk client ID), a `max_lifetime` of at most 300 seconds, and
  the scopes `read:repository read:issue read:user read:organization write:repository write:issue`.

Save the caller's client ID and secret as `FORGEJO_EXCHANGE_CLIENT_ID` and
`FORGEJO_EXCHANGE_CLIENT_SECRET`, and the auth source name as `FORGEJO_EXCHANGE_SOURCE`, in `.env`
or your deployment's secret store. No credentials are committed to this workspace.

### Exchange errors

The exchange needs token-exchange patch v3 or later (`forgejo-token-exchange-v3.patch`, packaged
as Forgejo `17.0.2+strix-actions-rerun-v1-token-exchange-v3-admin-v2`), the revision that adds
`error_reason`. It answers subject-token failures with RFC 8693's `invalid_request` plus a
machine-readable `error_reason`, and server-side outages with 503 `temporarily_unavailable`. The
server classifies each response by its status, `error` and `error_reason` only, never by
`error_description`:

| Forgejo answers                                                                                         | `error_reason`                                    | The MCP client gets                                                      |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------ |
| 400 `invalid_request`                                                                                   | `subject_token_invalid`, `subject_token_expiring` | 401 `invalid_token` challenge; re-authorize with Clerk                   |
| 400 `invalid_request`                                                                                   | `subject_not_linked`                              | plain 403 `access_denied`; link the Clerk account in Forgejo             |
| 400 `invalid_scope`                                                                                     | none                                              | 403 `insufficient_scope` naming the scopes to request                    |
| 503 `temporarily_unavailable`, or any 5xx                                                               | `issuer_unavailable`, `source_unavailable`        | 503 `temporarily_unavailable` with Forgejo's `Retry-After`, no challenge |
| `invalid_client`, `unauthorized_client`, `invalid_target`, `invalid_grant`, or any other code or reason | any                                               | 500 `server_error`, no challenge; check the caller, policy and source    |

`source_unavailable` covers a missing, disabled or misconfigured authentication source or
policy, so fix the Forgejo configuration rather than waiting it out. A Clerk JWKS outage at this
server is also answered 503 `temporarily_unavailable` with `Retry-After: 30`.

Forgejo verifies Clerk tokens offline, so revoking a token or signing a user out in Clerk does
not stop access until that Clerk token expires, plus up to `max_lifetime` for any token already
exchanged. Keep Clerk's access-token lifetime short. To cut off a user at once, remove their
account link, the policy or the caller application in Forgejo; Forgejo rechecks all three on every
API call.

Set `MCP_PUBLIC_URL` to the external HTTPS origin, `FORGEJO_HOST` to the one Forgejo deployment,
and `CLERK_FRONTEND_API` and `CLERK_PUBLISHABLE_KEY` to the Clerk instance. Generate
`MCP_APPROVAL_KEY` once with `openssl rand -base64 32`; rotating it only invalidates pending
mutation approvals. Set `MCP_ALLOWED_USERS` if the deployment should accept only selected
usernames. Read-only tools are enabled by default; set `MCP_READ_ONLY=false` to expose mutations.
For a new deployment, generate `MCP_ENCRYPTION_KEY` separately with `openssl rand -base64 32`
to encrypt CI task data. This key is required even in read-only mode.

```sh
docker compose up --build -d
```

Compose binds the server on loopback port 3000 and persists CI tasks in a named volume.
Put an HTTPS reverse proxy in front of it. Forward the original public `Host` header; the server
validates it against `MCP_PUBLIC_URL`. Do not cache metadata or MCP responses. Apply proxy request
timeouts appropriate to the `run watch` and `pr checks` durations you use. MCP requests use JSON
responses, so SSE buffering settings are not required. The server needs outbound HTTPS to the
Clerk Frontend API and to Forgejo.

Example Caddy configuration:

```caddy
forgejo-mcp.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

Connect clients to `https://forgejo-mcp.example.com/mcp`. An unauthenticated request returns HTTP
401 with a `WWW-Authenticate` challenge naming the protected-resource metadata, which points
clients at Clerk for registration and login. For browser MCP clients, add the browser
application's origin to `MCP_ALLOWED_ORIGINS`.

### Claude Code and CI watches

Claude Code connects to the server directly over HTTP:

```sh
claude mcp add --transport http forgejo https://forgejo-mcp.example.com/mcp
```

The first tool use opens the OAuth login. Claude Code v2.1.304 or later on its v2 MCP runtime
negotiates protocol 2026-07-28 and declares the tasks extension, which makes the `watch_pr` tool
visible. A `watch_pr` call on running CI returns a task immediately; Claude Code polls it with
`tasks/get` every 10 seconds and resumes the session when the task completes, even if it was
idle. Bridges that negotiate 2025-11-25 only, such as Executor, keep every other tool but do not
see `watch_pr`. See the [MCP package README](../packages/forgejo-mcp/README.md) for the
`watch_pr` contract.

Task polls are short JSON requests, so long CI runs need no special proxy timeouts. Keep
`MCP_DATABASE_PATH` on a persistent volume and back it up with `MCP_ENCRYPTION_KEY`. Run a
single replica so each task poll sees the same SQLite database. The exchanged-token cache
and per-user exchange limit are local to the process.

When upgrading from the Forgejo OAuth broker, keep the existing database volume and encryption
key. Restart any watches created under the old broker: they were scoped to broker-issued client
IDs, not Clerk client IDs. The server no longer writes OAuth records, but encrypted legacy
records may still be present in an upgraded database.

The local test suite exercises the protocol against a fake Clerk and a fake Forgejo token endpoint
that checks the exchange wire contract. Before wider
use, connect your target MCP client, confirm the step-up to `forgejo:write` works, and verify the
intended read/write policy.

## MCP protocol compatibility

The Bun service uses Effect 4.2.0 for modern discovery, tool listings, and standard tool calls,
including guarded writes when the deployment allows them. Both protocol eras share HTTP
admission, OAuth, tool validation, approvals, and the task database. A lost mutation response
reports the affected write as `unknown` without retrying; state-changing requests do not follow
redirects. The service runs OAuth verification and Forgejo exchange I/O through Effect. On
shutdown it stops pruning, drains HTTP, disposes both transports, then closes SQLite.

- Legacy clients keep the SDK's stateless HTTP framing for initialization, notifications, batches,
  and JSON replies. Effect 4.2's 2025 HTTP adapters are sessionful. The SDK delegates admitted
  standard listings and calls, including writes, to the same Effect handlers used by modern clients.
- Modern requests outside the native route use the SDK for exact routing, envelope, and continuation
  handling. This includes `tools/list` with a cursor: the SDK ignores cursors, whereas Effect
  rejects them. The SDK delegates admitted standard tools to Effect; no call falls back once
  dispatched. The native route retains the established JSON response shape, including its
  capability and annotation defaults.
- Effect advertises the Tasks extension and lists `watch_pr` only when the request declares it.
  Effect 4.2.0 has no `tasks/get` or `tasks/cancel` handler, and its tool result schema requires
  `content` rather than supporting `resultType: "task"`. The Tasks adapter serves these three
  operations after the same HTTP admission and OAuth checks, using the existing watch logic,
  identity and OAuth-client ownership, and SQLite store. Out-of-shape requests still go through
  SDK validation to preserve exact wire errors, including `-32020` for a mismatched Task
  `Mcp-Name` and `-32602` for malformed Task parameters or watch continuation state. An admitted
  request without the Tasks capability gets `-32021` directly from the adapter.

`bun test test/mcp-oauth.test.ts` checks both protocol eras at the authenticated `/mcp` endpoint,
including legacy negotiation and stateless batches, modern validation errors, and watch creation,
polling, results, cancellation, ownership, restart, token rotation, expiry, and pruning. The
entrypoint test starts the deployed Bun server against loopback Clerk and Forgejo fakes. It verifies
OAuth scope step-up and approval, a lost mutation response without replay, and watch creation,
polling, and cancellation against a real SQLite database in the same process. To run the entrypoint
test against a packaged Bun launcher, set `FORGEJO_MCP_TEST_BIN` to its absolute executable path and
run `bun test test/mcp-oauth.test.ts -t 'deployed MCP entrypoint'`.

## Native Nix packaging

`default.nix` builds the CLI and MCP adapters from the same core library. Pass the deployment's
pinned `pkgs`; the build fetches npm archives by their lockfile integrity hashes and bundles
offline. No install step runs when the service starts. `nix/dependencies.json` is the generated
production closure of `bun.lock`; run `bun run check:nix` to detect drift. To update it, run
`bun run generate:nix` and save the generated JSON as `nix/dependencies.json`.

`scripts/package-nix-source.sh` creates a deterministic, build-source-only archive for deployments
that cannot fetch the repository directly. Run it with GNU tar from the workspace root, supplying
an explicit output path. It excludes dependencies, Git metadata, credentials and databases.
Pin the unpacked Nix source hash in the deployment; keep the archive and pin in the same change.

The Nix package also contains the CLI. On a host that also runs a Forgejo server, use the
package's explicit path rather than replacing the server's administrative executable, which is
also named `forgejo`.
