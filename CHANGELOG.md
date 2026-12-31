# Changelog

## [0.8.0](https://github.com/wyattjoh/forgejo/compare/v0.7.0...v0.8.0) (2026-12-31)


### Features

* **mcp:** add pull request review and activity events ([#34](https://github.com/wyattjoh/forgejo/issues/34)) ([94c624f](https://github.com/wyattjoh/forgejo/commit/94c624f43a25419ede5bdb95bcc5db04bc393618))


### Bug Fixes

* **skill:** move rarely needed detail out of SKILL.md into references ([#32](https://github.com/wyattjoh/forgejo/issues/32)) ([ccccdce](https://github.com/wyattjoh/forgejo/commit/ccccdcef795e1402c0c74c6cfdeb4a148ca82b77))

## [0.7.0](https://github.com/wyattjoh/forgejo/compare/v0.6.0...v0.7.0) (2026-12-22)


### Features

* **mcp:** offer Forgejo webhooks as MCP events ([#29](https://github.com/wyattjoh/forgejo/issues/29)) ([5189c58](https://github.com/wyattjoh/forgejo/commit/5189c58a95612086031d0c0c19c9f197f304590b))

## [0.6.0](https://github.com/wyattjoh/forgejo/compare/v0.5.1...v0.6.0) (2026-12-22)


### Features

* **cli:** allow config to waive mutation approval ([#27](https://github.com/wyattjoh/forgejo/issues/27)) ([06249ba](https://github.com/wyattjoh/forgejo/commit/06249ba1f6926b35c8b5db5090514ea183fab967))

## [0.5.1](https://github.com/wyattjoh/forgejo/compare/v0.5.0...v0.5.1) (2026-12-13)


### Bug Fixes

* **skill:** document positional PR and issue indexes ([#25](https://github.com/wyattjoh/forgejo/issues/25)) ([3385c29](https://github.com/wyattjoh/forgejo/commit/3385c29a3675e1e67709797003842fce442a8627))

## [0.5.0](https://github.com/wyattjoh/forgejo/compare/v0.4.0...v0.5.0) (2026-12-12)


### ⚠ BREAKING CHANGES

* **mcp:** CLERK_OAUTH_CLIENT_ID and CLERK_OAUTH_CLIENT_SECRET are replaced by FORGEJO_EXCHANGE_CLIENT_ID, FORGEJO_EXCHANGE_CLIENT_SECRET and FORGEJO_EXCHANGE_SOURCE. Forgejo needs the token-exchange patch, a Clerk OIDC auth source, a confidential caller app and a jwt-format exchange policy.
* **mcp:** FORGEJO_OAUTH_CLIENT_*, MCP_ENCRYPTION_KEY and MCP_DATABASE_PATH are replaced by CLERK_FRONTEND_API, CLERK_PUBLISHABLE_KEY, CLERK_OAUTH_CLIENT_ID, CLERK_OAUTH_CLIENT_SECRET and MCP_APPROVAL_KEY. ForgejoOAuth and OAuthStore are removed.

### Features

* **mcp:** add repository file exploration tools ([1619e47](https://github.com/wyattjoh/forgejo/commit/1619e474f5f7764a8b3a0fbda3056afa3788f04a))
* **mcp:** authenticate as a Clerk resource server with token exchange ([142f0dd](https://github.com/wyattjoh/forgejo/commit/142f0ddc58b48059f9ac426ec5eabc7f8457d435))
* **mcp:** end watch_pr on superseded, no_checks and timeout, and prune expired tasks ([d9626c6](https://github.com/wyattjoh/forgejo/commit/d9626c69629d5db8f570338d5e89a580fa72309c))
* **mcp:** exchange Clerk tokens at Forgejo's token-exchange grant ([f8f1b01](https://github.com/wyattjoh/forgejo/commit/f8f1b0177c52eb15e25073579b857463f0a20ed2))
* **mcp:** honour failFast and requiredOnly in watch_pr ([076534e](https://github.com/wyattjoh/forgejo/commit/076534ee78843441821756b135c8cadae404ace4))
* **mcp:** serve MCP protocol 2026-07-28 on TypeScript SDK v2 ([3d76bb6](https://github.com/wyattjoh/forgejo/commit/3d76bb66dc9f2c95e33faeaadcbf42adb63ce7a5))
* **mcp:** watch pull request CI as an MCP task with watch_pr ([8051efa](https://github.com/wyattjoh/forgejo/commit/8051efa1f1dd167611c1c4293c3297f5f2df07c0))


### Bug Fixes

* **cli:** include safe Forgejo error details ([03abca8](https://github.com/wyattjoh/forgejo/commit/03abca8a9c1e3907042467e874d8fcefdd59dbd9))
* **cli:** keep failed job logs, accept run index, bound agent watches ([#23](https://github.com/wyattjoh/forgejo/issues/23)) ([1e39450](https://github.com/wyattjoh/forgejo/commit/1e39450368a9a01c14da0900dd13e4ef1ed53ac8))
* **mcp:** address watch_pr review findings ([0274b9d](https://github.com/wyattjoh/forgejo/commit/0274b9de57057e8afe0b5723b156aed040b9a4f7))
* **mcp:** answer a Clerk JWKS outage with a retryable 503 ([2dd4fb9](https://github.com/wyattjoh/forgejo/commit/2dd4fb907bc7bb8d3086e64112a6e24e57fd021d))
* **mcp:** answer Forgejo exchange outages with a retryable 503 ([1688734](https://github.com/wyattjoh/forgejo/commit/168873442d21b90a6950edd443c5dde253cdf841))
* **mcp:** classify Forgejo exchange failures by error_reason ([c6b9db4](https://github.com/wyattjoh/forgejo/commit/c6b9db471ba2de848fb3e0fe69c790151270d5ae))
* **mcp:** echo caller requiredOnly, stop paging on short page, rewrap README ([b030f4f](https://github.com/wyattjoh/forgejo/commit/b030f4f82627ac29ca426d8914986e6732876035))
* **mcp:** follow RFC 6750 for malformed headers and step-up scope lists ([3d156ef](https://github.com/wyattjoh/forgejo/commit/3d156ef3a544ebbd620974362ee8d503dde85a1a))
* **mcp:** form-encode Forgejo exchange Basic credentials ([8823a77](https://github.com/wyattjoh/forgejo/commit/8823a7719898c7db579ef9130d2d9fba270cac0f))
* **mcp:** match Forgejo clock skew with no exp leeway on Clerk tokens ([bd19fe3](https://github.com/wyattjoh/forgejo/commit/bd19fe3c0fc6005050bd07ed2522140f2a70867c))
* **mcp:** page statuses by the first page's size when the server caps pages ([f1e71c7](https://github.com/wyattjoh/forgejo/commit/f1e71c78d0009adb3ef0391381a9e9cfc0acda06))
* **mcp:** reconcile Clerk auth with durable CI watches ([97d1c2f](https://github.com/wyattjoh/forgejo/commit/97d1c2ff2b7b658df4f53eafe8933137d25e0643))

## [0.4.0](https://github.com/wyattjoh/forgejo/compare/v0.3.0...v0.4.0) (2026-11-19)


### Features

* pass through commit status and run timing fields ([#18](https://github.com/wyattjoh/forgejo/issues/18)) ([a6bb116](https://github.com/wyattjoh/forgejo/commit/a6bb116213b88fc6f08b11a6f629745b8e77dfeb))

## [0.3.0](https://github.com/wyattjoh/forgejo/compare/v0.2.3...v0.3.0) (2026-11-17)


### Features

* let issue and pr edit clear labels ([#16](https://github.com/wyattjoh/forgejo/issues/16)) ([84bc95c](https://github.com/wyattjoh/forgejo/commit/84bc95cb0b13c269457ca3911101fcbc03d8ae4d))

## [0.2.3](https://github.com/wyattjoh/forgejo/compare/v0.2.2...v0.2.3) (2026-11-14)


### Bug Fixes

* release dependency security updates ([#13](https://github.com/wyattjoh/forgejo/issues/13)) ([50ec6c1](https://github.com/wyattjoh/forgejo/commit/50ec6c11e85af1e32b56a2d04c206b6345e1ed81))

## [0.2.2](https://github.com/wyattjoh/forgejo/compare/v0.2.1...v0.2.2) (2026-10-03)


### Bug Fixes

* **deps:** update all non-major dependencies ([#4](https://github.com/wyattjoh/forgejo/issues/4)) ([3889933](https://github.com/wyattjoh/forgejo/commit/388993342296f0030f5631e8a49cda50bcc71b7a))
* **deps:** update dependency zod to v4 ([#6](https://github.com/wyattjoh/forgejo/issues/6)) ([3ed80a4](https://github.com/wyattjoh/forgejo/commit/3ed80a483b3c68ef89bfe416f2d46a2b9449ce79))

## [0.2.1](https://github.com/wyattjoh/forgejo/compare/v0.2.0...v0.2.1) (2026-10-03)


### Features

* initial Forgejo CLI, MCP server, and SDK ([9029fe4](https://github.com/wyattjoh/forgejo/commit/9029fe479b21e09b8a938008a94ca67f5c1ef6cd))


### Bug Fixes

* document running the CLI through bunx with a pinned version ([d84932c](https://github.com/wyattjoh/forgejo/commit/d84932c1bf110fc65b27edc8d6e8907e51c3a4fe))


### Miscellaneous Chores

* roll versions back to 0.2.0, the last version published to npm ([60823c0](https://github.com/wyattjoh/forgejo/commit/60823c0f31ffce9ed93b494ca14a0b64bc1200d5))

## [0.3.0](https://github.com/wyattjoh/forgejo/compare/v0.2.0...v0.3.0) (2026-10-03)


### Features

* initial Forgejo CLI, MCP server, and SDK ([9029fe4](https://github.com/wyattjoh/forgejo/commit/9029fe479b21e09b8a938008a94ca67f5c1ef6cd))
