import { connectForgejo, type FetchAdapter } from "@wyattjoh/forgejo";

/**
 * Serves a host's swagger document from memory for a while, so each tasks/get poll does not
 * download it again. Only successful GETs of the document are kept.
 */
export function cacheSwagger(
  fetchAdapter: FetchAdapter,
  ttlMs = 5 * 60_000,
  now: () => number = Date.now,
): FetchAdapter {
  const cached = new Map<string, { text: string; type: string | null; expires: number }>();
  return async (input, init) => {
    const url = String(input);
    const isSwagger = url.endsWith("/swagger.v1.json") && (init?.method ?? "GET") === "GET";
    if (!isSwagger) return fetchAdapter(input, init);
    const hit = cached.get(url);
    const respond = (text: string, type: string | null) =>
      new Response(text, type ? { headers: { "content-type": type } } : undefined);
    if (hit && hit.expires > now()) return respond(hit.text, hit.type);
    const response = await fetchAdapter(input, init);
    if (!response.ok) return response;
    const text = await response.text();
    const type = response.headers.get("content-type");
    cached.set(url, { text, type, expires: now() + ttlMs });
    return respond(text, type);
  };
}

/** One swagger cache for the process, since each HTTP request builds a new server. */
const swaggerFetch = cacheSwagger(fetch);
/** `connectForgejo` over the shared swagger cache. */
export const connectCached: typeof connectForgejo = (options) =>
  connectForgejo({ fetch: swaggerFetch, ...options });
