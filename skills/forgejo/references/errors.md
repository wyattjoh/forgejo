# Error codes and recovery

Read this when an outcome has `status:"error"` and its `next_steps` is empty or unclear.

## `next_steps` first

`next_steps` is present only where the CLI already knew the recovery when it
failed, so **read it first and fall back to the table below when it is empty.**
It arrives populated on a failed `run`, `job`, or `artifact` selection that had
candidates, on `approval.required`, on `host.required` and `repo.required`, and
on a partial `repo clone`, `repo fork`, or `repo create`. Everywhere else,
including every transport failure, it is `[]`: an empty list means the CLI does
not know the recovery, never that none exists. At most 16 steps arrive, in
order, so a selection with many candidates cannot make an outcome unbounded.

Branch on `action`. Only `invoke` is an argv, and its `argv[0]` names the
program, which is **not** always `forgejo`: a partial `repo clone` recovers
through `git`. The other three re-issue the leaf named by the outcome's own
`command`, so no step repeats it.

| `action`  | Carries          | Do this                                                                              |
| --------- | ---------------- | ------------------------------------------------------------------------------------ |
| `select`  | `field`, `value` | Re-send the same input with `value` in place of the selector you sent for `field`    |
| `provide` | `field`          | Re-send the same input with `field` added; only you hold its value                   |
| `approve` | `grant`          | Re-send the identical request with `--approve <grant>` on argv                       |
| `invoke`  | `argv`           | Execute `argv` yourself. Read `argv[0]`; it is the program, and may not be `forgejo` |

A `select` `value` is shaped for the field it names, so it substitutes and never
converts. `run` and `job` take the whole field. `run download`'s `artifact` is a
list, so its `value` is one element and replaces only the entry that failed:
keep the list, and do not assign the bare string to `artifact`.

Where no step is offered, the code itself is the recovery:

| Code                                                                                                        | Recovery                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `argv.invalid`                                                                                              | Fix argv, not the Request. The message names the offending token. Reachable from any token argv does not read: a stray flag or positional, a valueless `--approve`, a split `--input-output json`, or `--version` with extras      |
| `request.invalid`                                                                                           | Fix the envelope or `input`. `error.details.issues` carries the validation issues                                                                                                                                                  |
| `request.unsupported_version`                                                                               | Send `schema_version: 1`                                                                                                                                                                                                           |
| `command.not_found`                                                                                         | The leaf is not in the catalog. Stop; do not improvise                                                                                                                                                                             |
| `host.required`, `host.not_found`, `host.ambiguous`                                                         | Send an explicit `input.host` matching one configured profile                                                                                                                                                                      |
| `repo.required`, `repo.invalid`                                                                             | Send `input.repo` as `OWNER/NAME`                                                                                                                                                                                                  |
| `git.remote_required`                                                                                       | `pr checkout` only. Send `input.remote` naming a Git remote of the current working directory that points at `input.repo`, and run the command from that checkout                                                                   |
| `repository.not_found`, `issue.*_not_found`, `pull_request.not_found`, `run.not_found`, `actions.not_found` | The target does not exist on the Host. Re-read before mutating                                                                                                                                                                     |
| `workflow.not_found`                                                                                        | Local only, from `workflow view`: the file is absent from the working directory's `.forgejo/workflows/` and `.github/workflows/`. A workflow the Host does not have reports `actions.not_found`                                    |
| `auth.required`, `auth.rejected`, `auth.forbidden`                                                          | Log in again with `auth login`, or use a token carrying the needed scope                                                                                                                                                           |
| `pull_request.branch_delete_failed`                                                                         | The pull request is merged and its head branch is not deleted. Never re-merge; delete the branch yourself or leave it                                                                                                              |
| `watch.poll_expired`                                                                                        | The first poll of a watch never answered within `timeout`, so nothing was observed. The Host is unresponsive; retry later or with a larger `timeout`                                                                               |
| `host.contract_incompatible`, `host.version`                                                                | The Host does not satisfy the pinned Forgejo contract. Stop                                                                                                                                                                        |
| `capability.unsupported`                                                                                    | Do not retry the mutation. Upgrade the Host or use a supported command                                                                                                                                                             |
| `approval.required`                                                                                         | Review the planned effects, then re-send with the returned grant                                                                                                                                                                   |
| `command.cancelled`                                                                                         | Stop. Do not retry automatically                                                                                                                                                                                                   |
| `api.method_unsupported`                                                                                    | The contract declares no operation under that method. `api` serves `GET`, `POST`, `PUT`, `PATCH`, and `DELETE`                                                                                                                     |
| `api.operation_not_advertised`, `api.unexpected_response`                                                   | The endpoint or status is absent from the advertised contract. Use a curated leaf                                                                                                                                                  |
| `api.output_required`                                                                                       | Set `input.output` so the binary response can be delivered to a file                                                                                                                                                               |
| `actions.too_many_artifacts`                                                                                | The run's artifact listing never reached its end. Page `/repos/{owner}/{repo}/actions/runs/{run_id}/artifacts` through `api`                                                                                                       |
| `result.too_large`                                                                                          | Narrow the request with `page`, `limit`, or `output`                                                                                                                                                                               |
| `<namespace>.response_too_large`                                                                            | The response is past the 16 MiB read limit, not a transport fault. Narrow it with `page` or `limit`, or fetch the content with a command that delivers to a file. An answer arrived, so read the ledger before retrying a mutation |
| `command.failed`                                                                                            | Unclassified. Report `diagnostics` and stop                                                                                                                                                                                        |
