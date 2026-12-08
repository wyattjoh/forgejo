import { Effect } from "effect";
import { readIO } from "./effect-read";
import { request, responseTooLarge, type FetchAdapter } from "./infrastructure";
import type { ActiveIdentity, HostInspector } from "./host-session";

/**
 * Creates the bounded production HTTP inspector used to validate a Forgejo login.
 *
 * @param fetchAdapter Injectable HTTP transport.
 * @returns A Host inspector that fetches version, user, and Swagger in order.
 */
export function createHttpHostInspector(fetchAdapter: FetchAdapter): HostInspector {
  return { inspect: (url, token) => Effect.runPromise(inspectHost(fetchAdapter, url, token)) };
}

/**
 * Reads version, authenticated identity, and advertised Swagger from a deployment in order.
 * @param fetchAdapter Transport owning the request signal and timeout policy.
 * @param url Canonical deployment URL.
 * @param token Credential used only for the authenticated requests.
 * @returns The validated server facts and bounded Swagger text.
 */
export const inspectHost = Effect.fn("forgejo.inspectHost")(function* (
  fetchAdapter: FetchAdapter,
  url: string,
  token: string,
) {
  const version = yield* getJson(
    fetchAdapter,
    `${url}/api/v1/version`,
    undefined,
    "host.version",
    "host",
  );
  const user = yield* getJson(fetchAdapter, `${url}/api/v1/user`, token, "auth.rejected", "auth");
  const swagger = yield* getText(
    fetchAdapter,
    `${url}/swagger.v1.json`,
    token,
    "host.swagger",
    "host",
  );
  return yield* Effect.try({
    try: () => ({ version: parseVersion(version), identity: parseIdentity(user), swagger }),
    catch: (error) => error,
  });
});

const getJson = Effect.fnUntraced(function* (
  fetchAdapter: FetchAdapter,
  url: string,
  token: string | undefined,
  code: string,
  domain: string,
) {
  const text = yield* getText(fetchAdapter, url, token, code, domain);
  return yield* Effect.try({ try: (): unknown => JSON.parse(text), catch: () => new Error(code) });
});
const getText = Effect.fnUntraced(function* (
  fetchAdapter: FetchAdapter,
  url: string,
  token: string | undefined,
  code: string,
  domain: string,
) {
  const result = yield* readIO(() =>
    request(fetchAdapter, url, {
      headers: token === undefined ? {} : { Authorization: `token ${token}` },
    }),
  );
  // A Swagger document or user record past the read bound is a size failure, not a Host that
  // cannot answer, so it reports under the namespace of the step that asked rather than under
  // that step's own failure code.
  if (result.kind === "too_large") return yield* Effect.fail(responseTooLarge(domain, result));
  if (result.kind !== "response")
    return yield* Effect.fail(new Error(result.kind === "cancelled" ? "command.cancelled" : code));
  if (result.response.status === 401) return yield* Effect.fail(new Error("auth.rejected"));
  if (result.response.status === 403) return yield* Effect.fail(new Error("auth.forbidden"));
  if (result.response.status < 200 || result.response.status >= 300)
    return yield* Effect.fail(new Error(code));
  return new TextDecoder().decode(result.response.body);
});
function parseVersion(value: unknown): string {
  if (!value || typeof value !== "object") throw new Error("host.version");
  const version = (value as { version?: unknown }).version;
  if (typeof version !== "string" || !version) throw new Error("host.version");
  return version;
}
function parseIdentity(value: unknown): ActiveIdentity {
  if (!value || typeof value !== "object") throw new Error("auth.rejected");
  const user = value as { id?: unknown; login?: unknown };
  const id = typeof user.id === "number" ? String(user.id) : user.id;
  if (typeof id !== "string" || !/^\d+$/.test(id) || typeof user.login !== "string" || !user.login)
    throw new Error("auth.rejected");
  return { id, login: user.login };
}
