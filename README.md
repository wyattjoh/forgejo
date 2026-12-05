# Forgejo

A Bun workspace with a reusable Forgejo library, a command-line client, and an HTTP MCP server.

This is an unofficial client. It is not affiliated with or endorsed by the
[Forgejo project](https://forgejo.org) or Codeberg e.V.

| Package                                                   | Purpose                                                                 |
| --------------------------------------------------------- | ----------------------------------------------------------------------- |
| [`@wyattjoh/forgejo`](packages/forgejo/README.md)         | Explicit-credential library and shared command runtime                  |
| [`@wyattjoh/forgejo-cli`](packages/forgejo-cli/README.md) | Human, Agent, and Request modes; local configuration and OS credentials |
| [`@wyattjoh/forgejo-mcp`](packages/forgejo-mcp/README.md) | Streamable HTTP at `/mcp`; Clerk OAuth and Forgejo token exchange       |

Use Bun 1.4.2 or later. The pinned Forgejo contract is 16.0.2; connections validate the selected
operations against the instance's advertised Swagger contract.

```sh
bun install --frozen-lockfile
bun run cli --version --agent
bun test
bun run typecheck
```

## Installing the CLI

The CLI and MCP server are published to npm and run on Bun:

```sh
bun add --global @wyattjoh/forgejo-cli # installs `forgejo`
bunx @wyattjoh/forgejo-mcp             # reads the environment described in .env.example
```

To run the CLI without installing it, use `bunx` with `-p`, because the executable name differs
from the package name. Pin an exact version so repeat runs come from Bun's global cache, and add
`--no-install` once it is cached so a cache miss fails instead of reaching npm:

<!-- x-release-please-start-version -->

```sh
bunx -p @wyattjoh/forgejo-cli@0.4.0 forgejo --version --agent      # downloads once
bunx --no-install -p @wyattjoh/forgejo-cli@0.4.0 forgejo issue list # cache only
```

<!-- x-release-please-end -->

The [agent skill](skills/forgejo/SKILL.md) uses the same pinned `bunx` invocation when `forgejo`
is not on `PATH`.

## HTTP MCP with Clerk OAuth

The MCP deployment connects to one configured Forgejo instance and is an OAuth protected resource
for a Clerk application. Clients log in to Clerk; the server exchanges each client token at
Forgejo's token-exchange grant for a short-lived Forgejo access token without writing access
tokens to disk. Forgejo must run token-exchange patch v3 or later, which verifies the Clerk token
and maps the Clerk user to a linked Forgejo account;
[deployment](docs/mcp-deployment.md#exchange-errors) names the paired revision.

1. In Clerk, define the scopes `forgejo:read` and `forgejo:write` and enable "Include Audience", so
   client tokens carry `https://forgejo-mcp.example.com/mcp` as their audience.
2. In Forgejo, add a Clerk OIDC auth source and have each user link their Clerk account. Register a
   **confidential OAuth application** for this server, and a token-exchange policy for that source
   and application with `access_token_format = "jwt"`,
   `access_audience = "https://forgejo-mcp.example.com/mcp"` and `access_any_client = true`. See
   [deployment](docs/mcp-deployment.md) for the policy's scopes and lifetime.
3. Copy [.env.example](.env.example) to `.env`. Set the instance URL, public MCP URL, Clerk Frontend
   API and publishable key, the Forgejo application's client ID and secret, the auth source name,
   and separate base64-encoded 32-byte keys for approvals and CI task encryption. The environment
   file is ignored by Git.
4. Run `bun run mcp`, or use the [Docker deployment instructions](docs/mcp-deployment.md).
5. Configure your MCP client to connect to `https://forgejo-mcp.example.com/mcp`. It discovers
   Clerk from the protected-resource metadata and runs Clerk's login.

**Read-only is the default.** Set `MCP_READ_ONLY=false` to enable write tools. A write needs the
client's `forgejo:write` scope, which the server requests through a step-up challenge. Writes keep
the CLI's two-call approval protocol, with MCP approval grants signed and bound to that user and
client.

The HTTP MCP exposes the remote repository, issue, pull-request, Actions, and dispatch commands.
CLI authentication, local Git/filesystem commands, diffs/logs/artifact delivery, and the raw `api`
escape hatch are excluded from HTTP tools. `repo fork` exposes only its remote fields;
`repo create` and `repo delete` are CLI-only. The complete CLI surface remains available in the CLI package.

## Validation and builds

```sh
bun test
bun run typecheck
bun run lint
bun run format:check
bun run check:generated
bun run check:paired-skill
bun run check:completions
bun run build:release
bun run build:mcp
```

Run `bunx lefthook install` once after `bun install` to check formatting and lint on staged files before each commit.

Tests cover the CLI behavior and the OAuth/MCP HTTP flow with fake Clerk and Forgejo transports.
A live deployment requires the linked Clerk accounts, Forgejo exchange application, and policy
described above.

Releases are cut by release-please from Conventional Commits; see [Releasing](docs/releasing.md).
