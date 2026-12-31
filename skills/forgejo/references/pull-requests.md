# Pull request diffs and checkouts

Read this before `pr diff` or `pr checkout`.

## Fetch a pull request diff

```sh
printf '%s\n' '{"schema_version":1,"request_id":"pr-diff-1","input":{"host":"https://forgejo.example","repo":"wyattjoh/project","index":42,"patch":true,"output":"/tmp/pr-42.patch"}}' \
  | forgejo pr diff --input-output json
```

Request mode always delivers the diff as bytes. Read the returned `result.path`;
the inline `diff` string exists only in Human mode.

## `pr checkout` writes to the current working directory

```sh
printf '%s\n' '{"schema_version":1,"request_id":"pr-checkout-1","input":{"host":"https://forgejo.example","repo":"wyattjoh/project","index":42,"remote":"origin"}}' \
  | forgejo pr checkout --input-output json
```

This leaf changes the Git working tree the caller is standing in: it fetches
`pull/<index>/head` into a local branch and switches to it, in the **current
working directory**, moving `HEAD` and rewriting tracked files. `repo clone`,
and `repo fork` with `clone: true`, also write to the filesystem, but they build
a new tree in a subdirectory instead of changing the one you are in. Run this
one from the checkout you mean.

Request mode never infers a Git remote, so `input.remote` is required there, and
an approved invocation missing it answers `git.remote_required` with the
checkout effect `failed`. Name a remote of that directory that points at
`input.repo`, since only the repository holding the pull request publishes that
ref; the CLI passes the name to Git rather than checking it, so a remote
pointing elsewhere fetches from elsewhere. Once a remote is resolved the
checkout effect carries it in `details.remote`, so an outcome names the source
it fetched from; `git.remote_required` is the one that cannot, because it
reports that no remote was resolved.

`input.branch` names the local branch and defaults to `pr-<index>`.
**`input.force: true` destroys work, committed as well as uncommitted.** It
becomes `git fetch --force` and `git switch --force`. Forcing the switch
discards uncommitted changes in the working tree, and forcing the fetch resets
the local branch to the pull request's head, orphaning any commit made on it.
Because the branch name defaults to `pr-<index>` it is reused, so a second
forced checkout of the same pull request is exactly where review fixes
committed on that branch go. Neither is undoable from the outcome. A checkout
that failed is telling you to commit, stash, or pick a different `input.branch`,
not to retry with `force`.
