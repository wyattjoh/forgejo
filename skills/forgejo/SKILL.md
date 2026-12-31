---
name: forgejo
description: 'Routes agent work through deterministic `forgejo --agent` mode instead of Human mode, covering repo, issue, pr, workflow, run, auth, and raw api leaves against a Forgejo host. Triggers on "forgejo", "Forgejo", "forgejo issue", "forgejo pr", "forgejo repo", "forgejo run", "forgejo api", "forgejo auth login", "--agent", "Request mode", "--input-output json", "approval.required", "Codeberg". Not for GitHub repositories, which use `gh`.'
allowed-tools: Bash(forgejo:*), Bash(bunx:*), Read
effort: medium
---

# forgejo

`forgejo` is a macOS command-line client for Forgejo 16.0.2 with three modes.
Human mode renders readable output, infers context, and prompts. Agent mode uses
ordinary schema-derived flags while disabling prompts and Host/repository
inference, then writes exactly one typed Command outcome. Request mode retains
the lower-level versioned JSON envelope.

Generated from `forgejo` v0.7.0. This skill supports CLI versions `>=0.7.0 <0.8.0` and Request schema version `1`.

## Use Agent mode, not Human mode

| Don't                                                                    | Do                                                                            | Why it matters                                    |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------------------------- |
| `forgejo issue list --repo owner/name`                                   | `forgejo issue list --agent --host https://forgejo.example --repo owner/name` | Without `--agent`, Human mode may infer or prompt |
| Pipe a JSON Request for an ordinary call                                 | Use the leaf's normal flags with `--agent`                                    | Agent mode removes envelope quoting               |
| Scrape Human output                                                      | Parse the single JSON Command outcome                                         | Human rendering is not a contract                 |
| Branch on error prose or the exit code alone                             | Branch on `error.code`                                                        | Codes are stable and namespaced                   |
| Improvise a GitHub-shaped command such as `pr ready` or `issue transfer` | Route only to a leaf in [references/commands.md](references/commands.md)      | An unsupported intent must stop                   |
| Retry a mutation that came back with work already done                   | Read `effects[].state` and reconcile                                          | A blind retry can duplicate completed work        |

### Agent-mode shape

```sh
forgejo <family> <leaf> --agent [normal leaf flags] [--dry-run] [--approve GRANT]
```

`api` remains a single-token family. Required positional values remain
positional: for example, create a repository with
`forgejo repo create NAME --agent --host HOST --owner OWNER`, not `--name NAME`.
Repeat list flags such as `--label`, `--assignee`, `--reviewer`, `--header`, and
`--field`. `issue edit` and `pr edit` replace the whole label set; clear it with
`--clear-labels`, which Request mode spells `"label": []`. Agent mode normalizes
numbers, durations, job selectors, and stable numeric run IDs, then the catalog
schema performs authoritative strict validation. It rejects unknown flags,
missing values, Actions run URLs, and `--help`; use help without `--agent`.
Outcomes have `request_id:null`; Agent mode invents neither correlation nor an
idempotency key.

Several leaves take a positional argument that is easy to mistake for a flag:

```sh
forgejo api ENDPOINT --agent --host HOST
forgejo run view RUN_ID --agent --host HOST --repo OWNER/REPO
forgejo run cancel RUN_ID --agent --host HOST --repo OWNER/REPO
forgejo run delete RUN_ID --agent --host HOST --repo OWNER/REPO
forgejo run download RUN_ID --agent --host HOST --repo OWNER/REPO --artifact NAME --dir DIR
forgejo run watch RUN_ID --agent --host HOST --repo OWNER/REPO
forgejo run rerun RUN_ID --agent --host HOST --repo OWNER/REPO
forgejo pr view INDEX --agent --host HOST --repo OWNER/REPO
forgejo pr checks INDEX --agent --host HOST --repo OWNER/REPO
forgejo pr diff INDEX --agent --host HOST --repo OWNER/REPO
forgejo pr merge INDEX --agent --host HOST --repo OWNER/REPO --rebase
forgejo issue view INDEX --agent --host HOST --repo OWNER/REPO
forgejo issue comment INDEX --agent --host HOST --repo OWNER/REPO --body TEXT
```

Every `pr` and `issue` leaf that acts on one pull request or issue takes its
`INDEX` positionally: `pr view`, `edit`, `comment`, `diff`, `checkout`,
`checks`, `review` and `merge`, and `issue view`, `edit`, `close`, `reopen`,
`comment`, `delete`, `pin` and `unpin`. There is no `--index`, `--endpoint` or
`--run` flag; `--index 90` fails with `argv.invalid`. In Agent mode, a numeric `RUN_ID` is
the stable Host-wide run ID. Selecting by repository run number is available
only through Request mode's structured `run` selector.

Agent mode never prompts or selects context. Supply `--host` and `--repo`
explicitly where needed. `FORGEJO_HOST` and Git remotes are Human-mode-only
conveniences. `--token-stdin`, `--body-file`, and `--input` are explicit byte
sources, not inference.

Request mode, the versioned JSON envelope, is in
[references/request-mode.md](references/request-mode.md).

## References

Read one when its case applies:

- [references/commands.md](references/commands.md): every leaf with its inputs and whether it needs approval.
- [references/actions.md](references/actions.md): watching, dispatching, rerunning or cancelling runs, logs and artifacts, `pr checks`.
- [references/api.md](references/api.md): `forgejo api`, for what no leaf covers.
- [references/pull-requests.md](references/pull-requests.md): `pr diff` and `pr checkout`, which can discard work.
- [references/errors.md](references/errors.md): recovery for an error code or a `next_steps` entry.
- [references/setup.md](references/setup.md): `forgejo` missing from `PATH`, the pinned `bunx` fallback, keyring trouble, logging in to a Host.
- [references/request-mode.md](references/request-mode.md): the versioned JSON envelope.

## Compatibility check

Before every routed invocation, run this no-stdin metadata command and parse its
one JSON outcome:

```sh
forgejo --version --agent
```

argv must be exactly those two tokens in any order. The legacy
`forgejo --version --input-output json` form returns the same metadata. Adding a command or any
other flag returns `argv.invalid`. Proceed only when all four hold:

- `status` is `"success"`,
- `result.cli_version` falls inside the supported range above,
- `result.request_schema_version` is `1`, and
- the exact leaf you intend to run appears as a `result.commands[].name`.

`result.commands` is an array of
`{"name":"issue list","mutation":false,"description":"..."}` objects sorted by
name, so it also reports which leaves are unconditionally approval-gated and
what each one does. Otherwise stop without invoking the target command and tell
the caller to install a compatible `forgejo` release.

`result.build` reports which binary answered, as
`{"commit":"a1b2c3d4e5f6","source":"release"}`. `source` is `release` for a
binary cut by the release workflow, `dev` for one built locally, and `source`
for an unbuilt tree. Read it when a command misbehaves in a way the
documentation says is fixed: `cli_version` alone cannot distinguish two builds
of the same unreleased version, so a `dev` build whose `commit` is behind the
repository is the likely explanation before the defect is. A `commit` ending in
`-dirty` was built from uncommitted changes and describes nothing reproducible.

## Approval protocol

Every leaf marked `yes` in
[references/commands.md](references/commands.md) is approval-gated. `api` is marked
`conditional`: read-only for `GET`, approval-gated for every other method it
accepts.

`approval.required` is a step for you, not a request for human interaction: the
grant is in the outcome, and you re-send with it yourself. Stop for the user only
when the planned effects go beyond what they asked for.

The user can waive this step with `"require_approval": false` in the CLI's
`config.json`. A gated command then executes on the **first** call, so never send
one just to see its plan; use `--dry-run` for that. Do not change this setting
unless the user asks.

In Agent mode, send the normal flags with no `--approve`, review the typed
outcome, then repeat the same command values and append the `grant` from its
`next_steps` approve action as `--approve <grant>`. The Request-envelope form
uses the equivalent numbered steps.

1. Send the Request with no `--approve`. Unless approval is waived, a gated command answers
   `status:"error"` with `error.code` of `approval.required`, the planned
   `effects`, `error.details.plan_digest`, and `error.details.approve`.
2. `error.details.approve` is the complete argv pair, for example
   `--approve 9f2c...:2938`. Append those two tokens verbatim to the same argv
   and re-send the byte-identical Request.

Rules:

- Use only the returned grant. Never invent, widen, cache, or reuse one across
  commands.
- The grant is `<plan digest>:<10-minute wall-clock bucket>`, so it can expire
  seconds after it is issued. If the retry answers `approval.required` again,
  read the **new** `error.details.approve` and re-send promptly. Do not loop more
  than once without reporting back to the caller.
- The digest covers the normalized command input. Changing any input value
  invalidates the grant, so reuse the exact Request string rather than
  recomposing it.
- Re-run the compatibility check before the approved invocation.
- `run rerun` runs its Host capability preflight _before_ issuing a grant, so
  `error.details.target` and `error.details.context` describe the real run you
  are about to restart. Read them before approving.

### `pr review` overloads the word "approve"

`input.approve: true` is the review event (`APPROVED`); omit it for a `COMMENT`
review, or send `input.request_changes: true`. The argv `--approve <grant>` is
the mutation approval grant. Keep them separate, and never put a valueless
`--approve` flag in Request-mode argv. Forgejo also rejects a review that
approves your own pull request; expect a `pull_request.*` error, not a no-op.

### Dry runs

`--dry-run` is argv-only in Request mode; there is no `dry_run` input field. It
applies only to approval-gated invocations, so on a read-only leaf it is ignored
and the command really executes. A dry run returns `status:"success"`,
`context.plan_digest`, and the planned `effects`. It does **not** return a usable
grant, so a real run still starts at step 1.

## Reading a Command outcome

Exactly one newline-terminated JSON object on stdout, at most 8 MiB before it is
replaced by `result.too_large`.

| Field         | Read it for                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| `status`      | `"success"` or `"error"`, nothing else                                                                  |
| `result`      | Typed payload, or `null` on a total failure                                                             |
| `error`       | `{code, message, details}`. Branch on `code`                                                            |
| `context`     | Safe provenance such as `plan_digest`, resolved repository, Host selection source                       |
| `effects`     | Ordered ledger. Each `state` is `planned`, `skipped`, `succeeded`, `failed`, or `unknown`               |
| `diagnostics` | Bounded, redacted supporting output: at most 16 entries, 16 KiB each, 64 KiB total                      |
| `next_steps`  | Typed recoveries, only when already known. Often `[]`. See [references/errors.md](references/errors.md) |

**A partial outcome has `status:"error"` and a non-null `result`.** Real work
landed. `auth login` returning `auth.git_config_failed` persisted the credential
and the Host profile but failed to configure the Git credential helper.
`issue create` with labels is a two-effect plan that can create the issue and
then fail label replacement. Report exactly which effects succeeded, and never
blind-retry.

### `planned` means no evidence it was sent, `unknown` means maybe

Reconcile against the ledger, and read these two states exactly:

- `planned` on a failed command means this client has no evidence the request
  left it. A failure before the send, including one from a read the command made
  first, lands here.
- `unknown` means the Host answered, or began answering, and this client cannot
  say what came of the request. **Never retry an `unknown` effect.** Read the
  Host's own state first, with `pr view`, `run list`, or `api` against the same
  resource.

An `unknown` carries why it is unknown in its `details`: `transmitted: true`
when the mutation was sent and the failure came after, `scheduled: true` for a
merge the Host accepted and will run later.

**One residual gap.** The evidence is the Host's answer, so a connection that
dies after the request was written but before any answer arrives cannot be told
apart from one that never connected. Both report `planned` under a `*.network`
code. For a non-idempotent mutation, `workflow run` above all, confirm against
the Host with `run list` or the matching read before retrying a `planned` effect
that failed that way.

Exit codes are `0` for success, `2` for `argv.invalid` and `request.invalid`, and
`1` for everything else including a partial outcome. Read the outcome, not the
exit code.

### `pr merge`: read `scheduled` before reporting a merge

With `when_checks_succeed: true`, Forgejo may schedule the merge rather than
perform it. That outcome is `status:"success"` with `result.scheduled: true`
and the merge effect in state `unknown` carrying `details.scheduled: true`: the
Host accepted the merge and will run it later, so nothing has merged yet and no
branch was deleted. Only `scheduled: false` with `succeeded` effects means the
pull request is merged now.

With `delete_branch: true`, Forgejo deletes the head branch inside the merge
call, after the merge itself has landed, and answers a refusal (a protected or
default head branch) as the call's own failure. `pr merge` asks the pull request
what actually happened before reporting, so that outcome is a partial one:
`status:"error"` with `error.code` `pull_request.branch_delete_failed`,
`result.scheduled: false`, and the ledger reading `pull_request.merge`
`succeeded` with `branch.delete` `failed`. The merge is done; delete the branch
yourself or leave it. A merge the Host refused outright reports both effects
`failed`, and one it will not confirm either way reports them `unknown`.

Collections are bounded at 1000 items and set a `truncated` flag.

## Waiting and settled checks

- `run watch` and `pr checks` with `--watch` do not fail on a timeout: read `result.complete` before
  you report that anything finished, and set `--timeout`.
- `complete` on `pr checks` means settled, not passing: read `passing` and `state` for that. With
  `total_count` 0 it never completes, since the repository has no CI or its checks have not arrived.
- A numeric `RUN_ID` is the Host-wide ID. Logs, artifacts and binary answers go to a file; read the
  returned path.
- `workflow list` and `workflow view` read the current checkout, never the Host.
