import { createHash } from "node:crypto";
import { Effect, Result, Schema } from "effect";
import { createRemoteJWKSet, customFetch, errors, jwtVerify, type JWTPayload } from "jose";
import type { ActiveIdentity, FetchAdapter } from "@wyattjoh/forgejo";
import { AuthFailure, type AuthenticatedUser, type McpAuth } from "./auth";
import type { McpConfig } from "./config";

/**
 * MCP scope that every request needs.
 */
export const readScope = "forgejo:read";
/**
 * MCP scope that mutation tools additionally need.
 */
export const writeScope = "forgejo:write";
const supportedScopes = [readScope, writeScope];
/**
 * Forgejo API scopes requested at the token exchange for each MCP scope a request needs. A write
 * request asks for both entries. The Forgejo exchange policy must permit every scope listed here.
 */
export const forgejoScopes = {
  [readScope]: ["read:repository", "read:issue", "read:user", "read:organization"],
  [writeScope]: ["write:repository", "write:issue"],
} as const satisfies Record<string, readonly string[]>;
type McpScope = keyof typeof forgejoScopes;
const tokenExchange = "urn:ietf:params:oauth:grant-type:token-exchange";
const accessTokenType = "urn:ietf:params:oauth:token-type:access_token";
// Forgejo exchange policies cap issued tokens at five minutes; anything longer is not the contract.
const maxExchangedLifetime = 300;
const nonempty = Schema.String.check(Schema.isNonEmpty());
const tokenReply = Schema.Struct({
  access_token: nonempty,
  token_type: Schema.String.check(Schema.makeFilter((value) => value.toLowerCase() === "bearer")),
  issued_token_type: Schema.Literal(accessTokenType),
  expires_in: Schema.Finite.check(
    Schema.isGreaterThan(0),
    Schema.isLessThanOrEqualTo(maxExchangedLifetime),
  ),
});
const decodeExchangeError = Schema.decodeUnknownResult(
  Schema.Struct({
    error: Schema.String,
    // A reason only matters for invalid_request. Ignore other reason shapes for other codes.
    error_reason: Schema.optionalKey(Schema.Unknown),
  }),
);
const retryAfterSeconds = Schema.is(Schema.String.check(Schema.isPattern(/^\d{1,6}$/)));
const identityReply = Schema.Struct({
  id: Schema.Union([
    // Preserve the API's integer IDs and the legacy decimal string representation.
    Schema.Finite.check(
      Schema.makeFilter(Number.isInteger),
      Schema.isGreaterThanOrEqualTo(0),
      Schema.isLessThan(1e21),
    ),
    Schema.String.check(Schema.isPattern(/^\d+$/)),
  ]),
  login: nonempty,
});
const cacheMargin = 30_000;
const clockTolerance = 30;
const exchangesPerMinute = 60;
// Seconds a client should wait after a Clerk JWKS outage, matching Forgejo's exchange outages.
const outageRetryAfter = "30";
// jose error codes that describe the presented token; every other failure is an outage.
const tokenErrors = new Set([
  errors.JWTClaimValidationFailed.code,
  errors.JWTExpired.code,
  errors.JOSEAlgNotAllowed.code,
  errors.JOSENotSupported.code,
  errors.JWSInvalid.code,
  errors.JWTInvalid.code,
  errors.JWKSNoMatchingKey.code,
  errors.JWKSMultipleMatchingKeys.code,
  errors.JWSSignatureVerificationFailed.code,
]);

// RFC 6749 §2.3.1: HTTP Basic client credentials are form-urlencoded before base64 encoding.
const formEncode = (value: string) => new URLSearchParams([["", value]]).toString().slice(1);

type Exchanged = { token: string; identity: ActiveIdentity; expires: number };
type Verified = {
  token: string;
  payload: JWTPayload;
  subject: string;
  clientId: string;
  scopes: string[];
};

/**
 * An OAuth 2.0 protected resource whose authorization server is Clerk.
 *
 * Client access tokens are verified offline against Clerk's JWKS, then exchanged at Forgejo's
 * token-exchange grant (RFC 8693, a patched Forgejo) for a Forgejo access token of at most five
 * minutes. No per-user state outlives the process; exchanged tokens are cached in memory until
 * shortly before they expire.
 */
export class ClerkAuth implements McpAuth {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;
  private readonly cache = new Map<string, Exchanged>();
  private readonly pending = new Map<string, Promise<Exchanged>>();
  private readonly exchangeCounts = new Map<string, { start: number; count: number }>();

  /**
   * @param config Deployment configuration; supplies the Clerk Frontend API and the Forgejo
   *   exchange caller's credentials.
   * @param fetchAdapter Outbound HTTP for JWKS, token exchange and Forgejo identity lookups.
   * @param now Clock in milliseconds, injectable for tests.
   */
  constructor(
    readonly config: McpConfig,
    private readonly fetchAdapter: FetchAdapter = fetch,
    private readonly now: () => number = Date.now,
  ) {
    this.jwks = createRemoteJWKSet(new URL(`${config.clerkFrontendApi}/.well-known/jwks.json`), {
      timeoutDuration: 5_000,
      cooldownDuration: 30_000,
      cacheMaxAge: 10 * 60_000,
      [customFetch]: (url, init) =>
        this.fetchAdapter(url, {
          method: init.method,
          headers: init.headers,
          signal: init.signal,
          redirect: "error",
        }),
    });
  }

  /**
   * The protected resource URI clients request tokens for.
   */
  get resource(): string {
    return `${this.config.publicUrl}/mcp`;
  }

  /**
   * The RFC 9728 metadata URL advertised in every challenge.
   */
  get resourceMetadataUrl(): string {
    return `${this.config.publicUrl}/.well-known/oauth-protected-resource/mcp`;
  }

  async handle(request: Request): Promise<Response | undefined> {
    const { pathname } = new URL(request.url);
    if (
      pathname !== "/.well-known/oauth-protected-resource" &&
      pathname !== "/.well-known/oauth-protected-resource/mcp"
    )
      return undefined;
    if (request.method !== "GET")
      return Response.json(
        { error: "invalid_request" },
        { status: 405, headers: { Allow: "GET" } },
      );
    return Response.json({
      resource: this.resource,
      authorization_servers: [this.config.clerkFrontendApi],
      scopes_supported: supportedScopes,
      bearer_methods_supported: ["header"],
    });
  }

  challenge(failure: AuthFailure): Response {
    const metadata = `resource_metadata="${this.resourceMetadataUrl}"`;
    const headers = { "Cache-Control": "no-store" };
    switch (failure.kind) {
      case "unauthenticated":
        return Response.json(
          { error: "unauthorized" },
          {
            status: 401,
            headers: { ...headers, "WWW-Authenticate": `Bearer ${metadata}, scope="${readScope}"` },
          },
        );
      case "invalid_token":
        return Response.json(
          { error: "invalid_token" },
          {
            status: 401,
            headers: {
              ...headers,
              "WWW-Authenticate": `Bearer error="invalid_token", ${metadata}, scope="${readScope}"`,
            },
          },
        );
      case "insufficient_scope":
        return Response.json(
          { error: "insufficient_scope" },
          {
            status: 403,
            headers: {
              ...headers,
              "WWW-Authenticate": `Bearer error="insufficient_scope", scope="${failure.scopes.join(" ")}", ${metadata}`,
            },
          },
        );
      // No challenge: re-authorizing cannot help a valid user who is not allowed here.
      case "forbidden":
        return Response.json({ error: "access_denied" }, { status: 403, headers });
      case "rate_limited":
        return Response.json(
          { error: "rate_limited" },
          { status: 429, headers: { ...headers, "Retry-After": "60" } },
        );
      // No challenge: the client's token is fine, so it should retry rather than re-authorize.
      case "retryable_outage":
        return Response.json(
          { error: "temporarily_unavailable" },
          {
            status: 503,
            headers: failure.retryAfter
              ? { ...headers, "Retry-After": failure.retryAfter }
              : headers,
          },
        );
      case "server_error":
        return Response.json({ error: "server_error" }, { status: 500, headers });
    }
  }

  authenticate(request: Request, options: { write: boolean }): Promise<AuthenticatedUser> {
    return Effect.runPromise(this.authenticateRequest(request, options));
  }

  private readonly authenticateRequest = Effect.fn("forgejo-mcp.authenticate")(function* (
    this: ClerkAuth,
    request: Request,
    options: { write: boolean },
  ) {
    const header = request.headers.get("authorization");
    if (!header) return yield* Effect.fail(new AuthFailure("unauthenticated"));
    const match = header.match(/^Bearer ([A-Za-z0-9._~+/-]+=*)$/i);
    // A malformed header is treated like a missing token (RFC 6750 §3.1: no error code).
    if (!match) return yield* Effect.fail(new AuthFailure("unauthenticated"));
    const verified = yield* this.verify(match[1]!);
    const requested: McpScope[] = options.write ? [readScope, writeScope] : [readScope];
    if (
      !verified.scopes.includes(readScope) ||
      (options.write && !verified.scopes.includes(writeScope))
    ) {
      const needed = verified.scopes.includes(readScope) ? requested : [readScope];
      return yield* Effect.fail(
        new AuthFailure("insufficient_scope", {
          scopes: this.union(verified.scopes, needed),
        }),
      );
    }
    const exchanged = yield* this.exchanged(verified, requested);
    if (
      this.config.allowedUsers.length &&
      !this.config.allowedUsers.includes(exchanged.identity.login)
    )
      return yield* Effect.fail(new AuthFailure("forbidden"));
    return {
      subject: verified.subject,
      clientId: verified.clientId,
      scopes: verified.scopes,
      identity: exchanged.identity,
      forgejoToken: exchanged.token,
    };
  });

  // Granted scopes first, then the missing ones, so re-authorization keeps existing access
  // (including non-Forgejo scopes such as offline_access).
  private union(granted: string[], required: string[]): string[] {
    return [...granted, ...required.filter((scope) => !granted.includes(scope))];
  }

  private readonly verify = Effect.fn("forgejo-mcp.verify")(function* (
    this: ClerkAuth,
    token: string,
  ) {
    const { payload } = yield* Effect.tryPromise({
      try: () =>
        jwtVerify(token, this.jwks, {
          issuer: this.config.clerkFrontendApi,
          audience: this.resource,
          typ: "at+jwt",
          algorithms: ["RS256"],
          requiredClaims: ["exp", "iat", "sub"],
          clockTolerance,
          currentDate: new Date(this.now()),
        }),
      // Clerk's JWKS could not be fetched or used; the token may be fine, so retry like Forgejo.
      catch: (error) =>
        error instanceof errors.JOSEError && tokenErrors.has(error.code)
          ? new AuthFailure("invalid_token")
          : new AuthFailure("retryable_outage", { retryAfter: outageRetryAfter }),
    });
    // jose's tolerance covers nbf but also stretches exp and never checks a future iat,
    // so match Forgejo: iat may lie clockTolerance ahead, exp gets no leeway.
    const now = this.now() / 1000;
    const clientId = payload.client_id;
    if (
      payload.exp! <= now ||
      payload.iat! > now + clockTolerance ||
      typeof payload.sub !== "string" ||
      !payload.sub ||
      typeof clientId !== "string" ||
      !clientId ||
      typeof payload.scope !== "string"
    )
      return yield* Effect.fail(new AuthFailure("invalid_token"));
    return {
      token,
      payload,
      subject: payload.sub,
      clientId,
      scopes: payload.scope.split(" ").filter(Boolean),
    };
  });

  private readonly exchanged = Effect.fn("forgejo-mcp.exchanged")(function* (
    this: ClerkAuth,
    verified: Verified,
    requested: McpScope[],
  ) {
    const key = `${createHash("sha256").update(verified.token).digest("base64url")}:${requested.join(" ")}`;
    const now = this.now();
    const cached = this.cache.get(key);
    if (cached && cached.expires > now) return cached;
    let pending = this.pending.get(key);
    if (!pending) {
      // A single exchange is shared by concurrent requests with the same token and scope.
      // It is bounded by its own I/O deadlines, not the first HTTP caller's lifetime.
      pending = Effect.runPromise(this.exchange(verified, requested));
      this.pending.set(key, pending);
    }
    const shared = pending;
    return yield* Effect.tryPromise({ try: () => shared, catch: oauthFailure }).pipe(
      Effect.tap((exchanged) =>
        Effect.sync(() => {
          this.prune(now);
          if (exchanged.expires > this.now()) this.cache.set(key, exchanged);
        }),
      ),
      Effect.ensuring(
        Effect.sync(() => {
          if (this.pending.get(key) === shared) this.pending.delete(key);
        }),
      ),
    );
  });

  private prune(now: number): void {
    if (this.cache.size > 1_000)
      for (const [key, entry] of this.cache) if (entry.expires <= now) this.cache.delete(key);
    // Entries live at most five minutes; a full cache of live entries is shed oldest first.
    for (const key of this.cache.keys()) {
      if (this.cache.size <= 10_000) break;
      this.cache.delete(key);
    }
    if (this.exchangeCounts.size > 10_000)
      for (const [key, state] of this.exchangeCounts)
        if (now - state.start > 60_000) this.exchangeCounts.delete(key);
  }

  private limitExchanges(subject: string): void {
    const now = this.now(),
      previous = this.exchangeCounts.get(subject),
      state = previous && now - previous.start < 60_000 ? previous : { start: now, count: 0 };
    state.count++;
    this.exchangeCounts.set(subject, state);
    if (state.count > exchangesPerMinute) throw new AuthFailure("rate_limited");
  }

  private readonly exchange = Effect.fn("forgejo-mcp.exchange")(function* (
    this: ClerkAuth,
    verified: Verified,
    requested: McpScope[],
  ) {
    yield* Effect.try({ try: () => this.limitExchanges(verified.subject), catch: oauthFailure });
    const credentials = Buffer.from(
      `${formEncode(this.config.forgejoExchangeClientId)}:${formEncode(this.config.forgejoExchangeClientSecret)}`,
    ).toString("base64");
    const response = yield* this.forgejoRequest("/login/oauth/access_token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: tokenExchange,
        auth_source: this.config.forgejoExchangeSource,
        subject_token: verified.token,
        subject_token_type: accessTokenType,
        requested_token_type: accessTokenType,
        resource: `${this.config.forgejoHost}/`,
        scope: requested.flatMap((scope) => forgejoScopes[scope]).join(" "),
      }),
    });
    const json = yield* readOAuthJson(response);
    if (!response.ok) {
      const body = Result.getOrUndefined(decodeExchangeError(json));
      // Forgejo, or its issuer or authentication source, is down; nothing the client holds is wrong.
      if (response.status >= 500 || body?.error === "temporarily_unavailable") {
        const retryAfter = response.headers.get("retry-after");
        return yield* Effect.fail(
          new AuthFailure("retryable_outage", {
            retryAfter: retryAfterSeconds(retryAfter) ? retryAfter : undefined,
          }),
        );
      }
      // RFC 8693 §2.2.2 subject-token failures; error_reason, never error_description, says why.
      if (body?.error === "invalid_request") {
        // A revoked, expired or expiring subject token is the client's problem; re-authorizing fixes it.
        if (
          body.error_reason === "subject_token_invalid" ||
          body.error_reason === "subject_token_expiring"
        )
          return yield* Effect.fail(new AuthFailure("invalid_token"));
        // No active Forgejo user is linked to the subject; re-authorizing with Clerk cannot fix that.
        if (body.error_reason === "subject_not_linked")
          return yield* Effect.fail(new AuthFailure("forbidden"));
      }
      if (body?.error === "invalid_scope")
        return yield* Effect.fail(
          new AuthFailure("insufficient_scope", {
            scopes: this.union(verified.scopes, requested),
          }),
        );
      return yield* Effect.fail(new AuthFailure("server_error"));
    }
    const body = yield* Schema.decodeUnknownEffect(tokenReply)(json).pipe(
      Effect.mapError(oauthFailure),
    );
    const identity = yield* this.identity(body.access_token);
    const subjectExpiry = (verified.payload.exp ?? 0) * 1000;
    return {
      token: body.access_token,
      identity,
      expires: Math.min(this.now() + body.expires_in * 1000, subjectExpiry) - cacheMargin,
    };
  });

  private readonly identity = Effect.fn("forgejo-mcp.identity")(function* (
    this: ClerkAuth,
    token: string,
  ) {
    const response = yield* this.forgejoRequest("/api/v1/user", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      yield* Effect.tryPromise({ try: async () => response.body?.cancel(), catch: oauthFailure });
      // The exchange succeeded but the account cannot use the API (disabled since, for example).
      return yield* Effect.fail(
        new AuthFailure(
          response.status === 401 || response.status === 403 ? "forbidden" : "server_error",
        ),
      );
    }
    const json = yield* readOAuthJson(response);
    const user = yield* Schema.decodeUnknownEffect(identityReply)(json).pipe(
      Effect.mapError(oauthFailure),
    );
    return { id: String(user.id), login: user.login };
  });

  private forgejoRequest(path: string, init: RequestInit) {
    return Effect.tryPromise({
      try: (signal) =>
        this.fetchAdapter(`${this.config.forgejoHost}${path}`, {
          ...init,
          redirect: "error",
          signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
        }),
      catch: oauthFailure,
    });
  }
}

const oauthFailure = (error: unknown) =>
  error instanceof AuthFailure ? error : new AuthFailure("server_error");
const readOAuthJson = (response: Response) =>
  Effect.tryPromise({ try: () => boundedJson(response), catch: oauthFailure });

async function boundedJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return undefined;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 64 * 1024) {
      await reader.cancel();
      throw new AuthFailure("server_error");
    }
    chunks.push(chunk.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}
