# The `api` escape hatch

Read this before calling `forgejo api`.

## Calling an endpoint

```sh
printf '%s\n' '{"schema_version":1,"request_id":"api-1","input":{"host":"https://forgejo.example","endpoint":"/repos/wyattjoh/project/releases","limit":10}}' \
  | forgejo api --input-output json
```

**`endpoint` is relative to the Swagger `basePath`, and the `/api/v1` prefix is
also accepted.** `/version` and `/api/v1/version` resolve to the same advertised
operation. The path must start with a single `/` and contain no `..` segment,
and the operation must be advertised in the Host's cached Swagger contract.

A trailing path parameter may span `/` where the contract describes no deeper
route matching those segments, so a multi-segment `{filepath}` such as
`PUT /repos/{owner}/{repo}/contents/docs/guide.md` resolves, and so does a head
branch containing `/` (such as `feature/login`) on
`/repos/{owner}/{repo}/pulls/{base}/{head}`. A parameter the contract types as an
id never spans `/`, so `/repositories/1/2/3` is refused as
`api.operation_not_advertised` rather than sent and answered with a not found.

A response status that operation does not advertise is
`api.unexpected_response`. `api` validates the advertised contract; it never
turns a private web route into an API capability. `api` serves GET, POST, PUT,
PATCH, and DELETE; `HEAD` and `OPTIONS` are refused as `api.method_unsupported`,
because the contract declares no operation under either, so neither is a way to
test whether something exists. Any method other than GET is approval-gated and
goes through the same two-step. `all` is GET-only: combining it with POST, PUT,
PATCH, or DELETE fails `request.invalid` before approval and before any request
reaches the Host.

`header`, `field`, and `raw_field` are arrays of strings, not objects:
`"field": ["name=value"]`, `"header": ["Accept: application/json"]`.

For an `api` write, send the body as `field`/`raw_field` pairs or as `input`
holding a **JSON-encoded string**. The CLI sends `Content-Type: application/json`
for `field`/`raw_field` bodies, and for an `input` body whose bytes parse as
JSON; any other `input` goes unlabelled. A `Content-Type` in `header` always
wins. On `api`, and only on `api`,
`field` values are JSON-parsed, so a base64 or numeric-looking value needs its
own quoting (`content="aGk="`); `raw_field` keeps a value verbatim, quotes
included. `workflow run` has no `raw_field`, because its `field` already sends
the value verbatim.
