# Workflows, runs and checks

Read this before you watch, dispatch, rerun or cancel a run, download logs or artifacts, or gate on `pr checks`. The examples use Request mode; in Agent mode pass the same fields as flags.

## `workflow list` and `workflow view` are local, not remote

These two leaves take no `host` and no `repo` because they never contact the
Host. They read `.forgejo/workflows/` and `.github/workflows/` from the **current
working directory** and return `result.source: "local"`. Run them from the
checkout you mean, and never present their output as the workflows configured on
a remote repository.
`workflow run`, and the whole `run` family, are genuinely remote and do take
`host` and `repo`.

## Watch an Actions run

```sh
printf '%s\n' '{"schema_version":1,"request_id":"run-watch-1","input":{"host":"https://forgejo.example","repo":"wyattjoh/project","run":{"kind":"id","value":1481},"interval":10,"timeout":900}}' \
  | forgejo run watch --input-output json
```

In Request mode `timeout` is capped at 540 seconds, below the ten-minute
command limit many harnesses enforce; a larger value is lowered, and the result
reports the applied `timeout` and `timeout_capped`. When the cap or budget runs
out the watch returns `complete: false` with the last observed state, and the
caller may invoke it again. A poll still hanging at the deadline is abandoned.

Watching never fails on a timeout. It returns `result.complete`,
`result.watching`, and `result.attempts`. `timeout` bounds it, applied after
the Request-mode cap: it polls at `interval` until the run settles or the budget
elapses, whichever comes first, and never sleeps past the budget. A final poll
that starts at the deadline is given a short grace to answer before it is
abandoned and its in-flight request cancelled. `interval` has a one-second floor.
Check `result.complete` before reporting that a run finished; a run still
`waiting`, `running`, `blocked`, or `unknown` has not.

`run watch`, `workflow run` with `watch: true`, and `pr checks` with
`watch: true` all share one polling loop, so all three treat failure the same
way. A poll that fails **part way through** a watch costs one interval and the
next poll is tried, so a single bad answer from the Host does not discard the
wait. A failure still live when the budget runs out is reported, not disguised
as an unfinished watch, which means a Host that keeps refusing can take up to
the whole `timeout` to surface its error. A failure on the **first** poll is
reported immediately without waiting, since nothing has been established to wait
on and a rejected token or an absent target never becomes transient. A first poll
that hangs past the whole budget fails with `watch.poll_expired`.

## Gate a merge on `pr checks`

```sh
printf '%s\n' '{"schema_version":1,"request_id":"pr-checks-1","input":{"host":"https://forgejo.example","repo":"wyattjoh/project","index":42,"watch":true,"interval":10,"timeout":600}}' \
  | forgejo pr checks --input-output json
```

Read three result fields together:

- `state` is the Host's own rollup of the head commit's statuses.
- `passing` follows Forgejo's status-check gate: true only when the checks are settled
  and the rollup is `success`. A `skipped` or `warning` rollup is not passing,
  matching what the Host enforces where a branch protection rule requires
  status checks. Where no rule requires them the Host will merge anyway, so
  `passing: false` is the conservative answer rather than a refusal.
- `complete` means settled, **not** passing: no check is still `pending`. A
  failed run is `complete` with `passing: false`.

An empty check list never counts as settled, so a repository with no CI
configured never reports `complete` and `watch: true` runs out its full
`timeout`. Read `total_count` to tell "no CI" from "checks still arriving".

## Rerun a failed run, which needs a Host extension

```sh
printf '%s\n' '{"schema_version":1,"request_id":"run-rerun-1","input":{"host":"https://forgejo.example","repo":"wyattjoh/project","run":{"kind":"id","value":1481}}}' \
  | forgejo run rerun --input-output json
```

`run rerun` needs the versioned, token-authenticated `actions-rerun@1` extension
exposing both the `run` and `job` routes. The probe runs before a grant is
issued, so an unsupported Host returns `capability.unsupported` and no approval.
Do not retry the mutation; upgrade the Host or use a supported command.

## Notes on the Actions surface

- A run reports Forgejo's own field names: `title`, `status`, `commit_sha`,
  `prettyref`, `created`, `updated`, `started`, `stopped`. There is no run-level `conclusion` or
  `attempt`; `attempt` exists only per job.
- `run list` accepts a short branch name for `ref` (`"main"` becomes
  `refs/heads/main`) and the `#12` pull form. A tag is indistinguishable from a
  branch once shortened, so it still needs the full `refs/tags/...`.
- `workflow run` dispatches on the Host without reading your working directory,
  and returns the created run. That run is thin, carrying its ids and web URL
  with the remaining fields null, so re-read it with `run view` for its fields.
  With `watch: true` it follows the shared watch-failure rules above, and a
  failure that survives them reports `partial_error` with the dispatch effect
  succeeded: the run is queued, so do not re-dispatch. A dispatch whose answer
  arrives and then cannot be read or understood (`actions.invalid_response`,
  `actions.response_too_large`, and `actions.network` once an answer had begun)
  reports the effect `unknown` with `details.transmitted`, which means the same
  thing: the Host has the request.
  A dispatch that fails with `actions.network` before any answer arrived reports
  `planned`, and that case cannot be distinguished from a connection the Host
  never read. Confirm with `run list` either way rather than dispatching again.
- `workflow run` inputs go through `field` only, as `"field": ["count=3"]`, and
  each value is sent to the Host exactly as written. Forgejo's contract declares
  dispatch inputs as a map of strings, so `count=3` arrives as `"3"` and
  `enabled=true` as `"true"`, and the workflow reads the string the caller
  wrote. Split on the first `=`, so the rest of the value may contain more.
  A value carrying structure is simply its own JSON text
  (`config={"retries":2}`), delivered verbatim for the workflow to parse. There
  is no `raw_field` here: it exists on `api`, whose body is arbitrary JSON, and
  there it is the form that suppresses JSON parsing. Passing `raw_field` to
  `workflow run` fails `request.invalid`.
- Per-job data comes from `run view` with `job`, and failed-job logs from
  `log_failed`. The two are mutually exclusive, since `log_failed` selects the
  failed jobs itself.
- `run cancel` against an already-completed run is a silent no-op success, not
  an error, so it is not evidence that a cancel took effect.
- `artifact` is an array of strings (`"artifact": ["build-output"]`), not a
  bare string. A bare string fails `request.invalid`.

## Bounded delivery writes bytes to a file

In Request mode, `pr diff`, `run view` with logs, `run download`, and any
non-JSON, non-text `api` response are never inlined. They return
`{"path":..., "bytes":..., "media_type":..., "sha256":...}`. Set `input.output`
to choose the destination, then Read that path. A binary `api` response with no
`output` fails `api.output_required`. On a write, that failure comes after the
Host answered, so the `api.request` effect reports `unknown`: the write landed
and only its answer was undeliverable. Never repeat the call to get the file;
re-read the resource instead.

`run view --log-failed` with `output` and several failed jobs writes one file per
job, with the job ID before the extension (`ci.log` becomes `ci.4.log`); each is
listed in `result.logs`. `RUN_ID` is the host-wide run ID, but a repo-local run
index, such as the `/actions/runs/48` in a `pr checks` target URL, is accepted
by `run view` and `run watch` only, and only when no run in the repository has
that ID. A mutation (`run delete`, `run cancel`, `run rerun`, `run download`)
takes the host-wide ID alone and reports `actions.not_found` for any other
number, so it never acts on a run you did not name. An ID that is neither an ID
nor an index also reports `actions.not_found`.

**Logs and artifacts have no size ceiling; everything else does.** `run view`
logs and `run download` artifacts are streamed straight to the destination, so
they are bounded by the disk they land on rather than by this client, and the
reported `bytes` and `sha256` describe the whole file. Every other response is
read into memory up to 16 MiB. Past that it is refused, never truncated, with
`<namespace>.response_too_large` carrying `details.limit_bytes`,
`details.response_bytes` (null when the Host advertised no length), and
`details.status`. Compare the two sizes to tell whether the request is possible
at all: a body far past the limit needs narrowing with `page` or `limit`, not a
retry. The transport worked in that case, which is why it is not a `*.network`
failure. A `details.status` other than 2xx means an oversized error page, so
treat it as that status rather than as an answer to narrow.
