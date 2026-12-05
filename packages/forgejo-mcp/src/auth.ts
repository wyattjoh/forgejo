import type { ActiveIdentity } from "@wyattjoh/forgejo";

/**
 * The verified caller of one MCP request and the short-lived Forgejo credential minted for it.
 */
export type AuthenticatedUser = {
  /**
   * The authorization server's stable user identifier (the access token's `sub`).
   */
  subject: string;
  /**
   * The MCP client application the user authorized (the access token's `client_id`).
   */
  clientId: string;
  /**
   * MCP scopes granted to the client's access token.
   */
  scopes: string[];
  /**
   * The Forgejo account the exchanged token resolved to.
   */
  identity: ActiveIdentity;
  /**
   * A Forgejo-audience bearer token exchanged for this request's scope needs; never the client's token.
   */
  forgejoToken: string;
};

/**
 * Why a request could not be authenticated; each kind maps to one HTTP response.
 */
export type AuthFailureKind =
  | "unauthenticated"
  | "invalid_token"
  | "insufficient_scope"
  | "forbidden"
  | "rate_limited"
  | "temporarily_unavailable"
  | "unavailable";

/**
 * A classified authentication failure. `scopes` lists the scopes a step-up must request;
 * `retryAfter` is the upstream delay in seconds before a temporary outage is worth retrying.
 */
export class AuthFailure extends Error {
  constructor(
    readonly kind: AuthFailureKind,
    readonly scopes: string[] = [],
    readonly retryAfter?: string,
  ) {
    super(kind);
  }
}

/**
 * What the HTTP app needs from an authentication scheme.
 */
export interface McpAuth {
  /**
   * Serves the scheme's own routes (discovery metadata); undefined for any other path.
   */
  handle(request: Request): Promise<Response | undefined>;
  /**
   * Verifies the request's bearer token and returns its user, or throws an {@link AuthFailure}.
   * `write` requests a Forgejo credential that can also mutate.
   */
  authenticate(request: Request, options: { write: boolean }): Promise<AuthenticatedUser>;
  /**
   * Renders the response for a failure, including any `WWW-Authenticate` challenge.
   */
  challenge(failure: AuthFailure): Response;
}
