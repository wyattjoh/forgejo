import { resolve } from "node:path";
import { normalizeDeploymentUrl } from "@wyattjoh/forgejo";

/**
 * Deployment configuration for the HTTP MCP server, read once at startup.
 */
export type McpConfig = {
  forgejoHost: string;
  publicUrl: string;
  /**
   * Clerk Frontend API origin; the authorization server and token issuer.
   */
  clerkFrontendApi: string;
  /**
   * Clerk publishable key; checked to name the same Frontend API.
   */
  clerkPublishableKey: string;
  /**
   * Confidential Forgejo OAuth application that calls Forgejo's token-exchange grant.
   */
  forgejoExchangeClientId: string;
  forgejoExchangeClientSecret: string;
  /**
   * Name of the Forgejo Clerk OIDC auth source whose exchange policy accepts Clerk tokens.
   */
  forgejoExchangeSource: string;
  /**
   * Base64 HMAC key (at least 32 bytes) signing mutation approval grants.
   */
  approvalKey: string;
  encryptionKey: string;
  databasePath: string;
  /**
   * Secret of the Forgejo webhook feeding MCP events; without it events are off.
   */
  webhookSecret?: string | undefined;
  listenHost: string;
  port: number;
  allowedOrigins: string[];
  allowedUsers: string[];
  readOnly: boolean;
};

/**
 * Decodes the Frontend API host embedded in a Clerk publishable key (`pk_<env>_<base64(host$)>`).
 */
function publishableKeyHost(key: string): string | undefined {
  const match = key.match(/^pk_(?:test|live)_([A-Za-z0-9+/=_-]+)$/);
  if (!match) return undefined;
  const decoded = Buffer.from(match[1]!, "base64").toString("utf8");
  return decoded.endsWith("$") ? decoded.slice(0, -1) : undefined;
}

/**
 * Reads and validates the configuration from environment variables.
 *
 * @param environment Variables to read; defaults to the process environment.
 * @returns The validated configuration.
 */
export function readConfig(
  environment: Record<string, string | undefined> = process.env,
): McpConfig {
  const required = (key: string) => {
    const value = environment[key];
    if (!value) throw new Error(`Missing ${key}`);
    return value;
  };
  const publicUrl = normalizeDeploymentUrl(required("MCP_PUBLIC_URL"));
  if (new URL(publicUrl).pathname !== "/")
    throw new Error("MCP_PUBLIC_URL must have no path prefix");
  const clerkFrontendApi = normalizeDeploymentUrl(required("CLERK_FRONTEND_API"));
  const frontendUrl = new URL(clerkFrontendApi);
  if (frontendUrl.protocol !== "https:" || frontendUrl.pathname !== "/")
    throw new Error("CLERK_FRONTEND_API must be an https origin");
  const clerkPublishableKey = required("CLERK_PUBLISHABLE_KEY");
  if (publishableKeyHost(clerkPublishableKey) !== frontendUrl.host)
    throw new Error("CLERK_PUBLISHABLE_KEY does not match CLERK_FRONTEND_API");
  const approvalKey = required("MCP_APPROVAL_KEY");
  if (Buffer.from(approvalKey, "base64").byteLength < 32)
    throw new Error("MCP_APPROVAL_KEY must be at least 32 base64-encoded bytes");
  const webhookSecret = environment.FORGEJO_WEBHOOK_SECRET || undefined;
  if (webhookSecret !== undefined && webhookSecret.length < 16)
    throw new Error("FORGEJO_WEBHOOK_SECRET must be at least 16 characters");
  const port = Number(environment.MCP_PORT ?? "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid MCP_PORT");
  const allowedOrigins = [
    ...new Set([
      new URL(publicUrl).origin,
      ...(environment.MCP_ALLOWED_ORIGINS ?? "")
        .split(",")
        .filter(Boolean)
        .map((value) => new URL(value.trim()).origin),
    ]),
  ];
  return {
    forgejoHost: normalizeDeploymentUrl(required("FORGEJO_HOST")),
    publicUrl,
    clerkFrontendApi,
    clerkPublishableKey,
    forgejoExchangeClientId: required("FORGEJO_EXCHANGE_CLIENT_ID"),
    forgejoExchangeClientSecret: required("FORGEJO_EXCHANGE_CLIENT_SECRET"),
    forgejoExchangeSource: required("FORGEJO_EXCHANGE_SOURCE"),
    approvalKey,
    encryptionKey: required("MCP_ENCRYPTION_KEY"),
    databasePath: resolve(environment.MCP_DATABASE_PATH ?? "data/oauth.sqlite"),
    webhookSecret,
    listenHost: environment.MCP_LISTEN_HOST ?? "127.0.0.1",
    port,
    allowedOrigins,
    allowedUsers: (environment.MCP_ALLOWED_USERS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
    readOnly: environment.MCP_READ_ONLY !== "false",
  };
}
