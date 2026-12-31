# Request mode

Read this before sending a versioned JSON envelope with `--input-output json`. Ordinary calls use Agent mode ([SKILL.md](../SKILL.md)).

```sh
forgejo <family> <leaf> [--approve GRANT] [--dry-run] --input-output json < request.json
```

## From Agent flags to input

Translate an `input` field to its same-named kebab-case Agent flag when representable; the
[generated table](commands.md) remains the authoritative catalog field list. Use the Request
shape for nested selectors when needed, or the Agent shorthands in
[SKILL.md](../SKILL.md#agent-mode-shape).

`api` is the one single-token family: `forgejo api --input-output json`. Request
mode activates when both `--input-output` and `json` appear in argv. There is no
`--input-output human`; omit both mode selectors for Human mode.

## The Request envelope

One UTF-8 JSON object on stdin, at most 1 MiB:

```json
{ "schema_version": 1, "request_id": "issue-list-1", "input": {} }
```

All three keys are required and unknown keys are rejected. `request_id` is a
caller-chosen correlation string matching `^[A-Za-z0-9._:-]{1,128}$`, echoed on
every outcome recoverable enough to carry it. It is neither authorization nor an
idempotency key. A `schema_version` other than `1` returns
`request.unsupported_version`.

**Every command input belongs in `input`.** Never pass command values through
argv, environment variables, or Human-mode prompts. Only the leaf selector,
`--approve <grant>`, `--dry-run`, and `--input-output json` belong on argv, in
any order. Request mode refuses anything else, naming the offending token in an
`argv.invalid` outcome before the command runs: a Human-mode flag such as
`--repo owner/name`, a positional past the leaf, and a valueless `--approve` are
all refused rather than ignored.

## `host` and `repo` are required in Request mode

The [generated table](commands.md) lists `host` and `repo` as optional input because they are
optional in the schema, but Request mode refuses to infer either one:

- Every Host-backed leaf needs an explicit `input.host` matching a configured
  profile, or the outcome is `host.required`. `FORGEJO_HOST` and Git-remote
  inference are Human-mode conveniences.
- Every repository-scoped leaf needs an explicit `input.repo` as `OWNER/NAME`,
  or the outcome is `repo.required`. A malformed selector fails the input schema
  first, so it reports `request.invalid` with a regex issue, not `repo.invalid`.

## Input shapes the generated table cannot express

| Input                           | Request shape                                                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`, `assignee`, `reviewer` | Arrays of strings, not repeated flags: `"label": ["bug", "p1"]`                                                                                             |
| `run`                           | `{"kind":"id","value":1481}` for a stable run ID, or `{"kind":"number","value":7}` for a repository run index. The Actions run URL is Human-mode argv sugar |
| `job`                           | `{"kind":"id","value":45}` or `{"kind":"name","value":"build"}`                                                                                             |
| `interval`, `timeout`           | Numbers of **seconds**, at most 3600; `interval` is at least 1. Agent/Human flags also accept `5s` and `1m` strings                                         |
| `page`, `limit`                 | Integers. `page` defaults to 1 and caps at 1000; `limit` defaults to 30 and caps at 100                                                                     |
| `method` (`api`)                | Defaults to `GET` and is upper-cased before validation                                                                                                      |
| `body_file`, `token_stdin`      | Agent/Human argv only. In Request mode, read the file yourself and send `body` or `token`                                                                   |

## Verify the CLI, then read

```sh
forgejo --version --input-output json

printf '%s\n' '{"schema_version":1,"request_id":"issue-list-1","input":{"host":"https://forgejo.example","repo":"wyattjoh/project","state":"open","limit":50}}' \
  | forgejo issue list --input-output json
```

## Approve a mutation, the two-step

```sh
request='{"schema_version":1,"request_id":"issue-create-1","input":{"host":"https://forgejo.example","repo":"wyattjoh/project","title":"Flaky pr checks","body":"Fails on rerun.","label":["bug"]}}'

printf '%s\n' "$request" | forgejo issue create --input-output json
# {"status":"error","error":{"code":"approval.required","details":{"plan_digest":"9f2c...","approve":"--approve 9f2c...:2938"}},"effects":[{"effect_id":"issue.create","state":"planned",...}]}

printf '%s\n' "$request" | forgejo issue create --approve 9f2c...:2938 --input-output json
```

Reuse the same `request` variable. Recomposing the document with any different
value changes the plan digest and invalidates the grant.

## Preview a destructive mutation first

```sh
printf '%s\n' '{"schema_version":1,"request_id":"repo-delete-preview","input":{"host":"https://forgejo.example","repo":"wyattjoh/scratch"}}' \
  | forgejo repo delete --dry-run --input-output json
```
