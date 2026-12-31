# Setup, `bunx` and login

Read this when `forgejo` is not on `PATH`, when the keyring fails, or when a Host needs a login.

## Local setup

- `forgejo` must be on `PATH`. It stores tokens with `Bun.secrets`: the login
  Keychain on macOS, and the Secret Service through libsecret on Linux. A
  missing libsecret or locked keyring surfaces as `keychain.failed`.
  When `forgejo` is not on `PATH` but Bun is, use the [`bunx` fallback](#running-through-bunx).
- Apple Silicon macOS and x86-64 Linux only. There is no Windows, Intel Mac,
  or ARM Linux build, and no Homebrew distribution.
- One active identity per Forgejo Deployment URL.
- Static shell completions ship in the release archive's `completions/`
  directory.

| Env var              | Purpose                                                       |
| -------------------- | ------------------------------------------------------------- |
| `FORGEJO_HOST`       | Default Host for **Human mode only**. Request mode ignores it |
| `FORGEJO_CONFIG_DIR` | Override the Host profile store directory                     |
| `FORGEJO_CACHE_DIR`  | Override the advertised Swagger contract cache directory      |

## Running through `bunx`

Substitute this prefix for `forgejo` in every command in this skill:

```sh
bunx -p @wyattjoh/forgejo-cli@0.7.0 forgejo --version --agent
bunx --no-install -p @wyattjoh/forgejo-cli@0.7.0 forgejo <family> <leaf> --agent ...
```

Always pin the exact version shown. An exact version runs the supported release
from Bun's global cache with nothing left to resolve; a bare package name or a
range may re-check npm and can pick up an unsupported release. Run the
compatibility check without `--no-install` so a cold cache downloads the package
once. Add `--no-install` to every later call, so a cache miss fails fast instead
of reaching the network.

## Log in to a Host

Prefer letting a person run Human mode, which prompts for the token with masked
input and never places it in argv:

```sh
forgejo auth login --url https://forgejo.example
```

`auth login` is the one Request whose `input` carries a secret:

```json
{
  "schema_version": 1,
  "request_id": "auth-1",
  "input": { "url": "https://forgejo.example", "token": "<personal access token>" }
}
```

If you must send it, read the token from a secret store at the point of use,
never persist the Request document to a file or a log, and never place a token
in argv or an environment variable. Outcomes redact token-like keys and
`token=`/`bearer` patterns before serialization, so the secret never reaches
`result`, `effects`, or `diagnostics`. `auth login` is also a mutation, so it
goes through the two-step approval in [SKILL.md](../SKILL.md#approval-protocol).
