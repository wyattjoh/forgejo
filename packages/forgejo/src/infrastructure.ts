import { createHash } from "node:crypto";
import { Effect } from "effect";
import { abandonBody } from "./adapters";
import {
  compareManifest,
  type Diagnostic,
  type Effect as LedgerEffect,
  type TransmittedFailure,
} from "./runtime";

/**
 * The one bound on how much of a response this client reads into memory.
 *
 * Every buffered read shares it: a REST body, the advertised Swagger document, and the cached copy
 * of that document. Bulk content a command delivers to a file is streamed instead of buffered and
 * is deliberately not subject to it; see `requestStream`.
 */
export const responseReadLimit = 16 * 1024 * 1024;
/** The result of a bounded HTTP request. */
export type HttpResponse = { status: number; headers: Headers; body: Uint8Array };
/**
 * Internal transport result that never exposes raw credentials.
 *
 * A failure reports whether the Host may have received the request. The compatibility transport
 * requires response headers as evidence; guarded writes also account for a lost answer after
 * handing the request to fetch.
 *
 * A response past the read bound is its own kind rather than a `network` failure. The transport
 * worked, the size is the problem, and the two imply opposite recoveries: retrying a request whose
 * answer is simply too big re-reads the same too-big answer. It is transmitted by definition,
 * since an answer arrived at all, so a mutation behind one still reports as possibly landed.
 */
export type TransportResult =
  | { kind: "response"; response: HttpResponse }
  | {
      kind: "too_large";
      message: string;
      limit: number;
      bytes: number | null;
      status: number;
      transmitted: true;
    }
  | {
      kind: "timeout" | "cancelled" | "network";
      message: string;
      transmitted: boolean;
      status?: number;
    };
/** A streamed transport result whose body is never held in memory. */
export type StreamResult =
  | { kind: "stream"; status: number; headers: Headers; body: ReadableStream<Uint8Array> }
  | { kind: "timeout" | "cancelled" | "network"; message: string; transmitted: boolean };
/** Minimal fetch seam for deterministic transport tests. */
export type FetchAdapter = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
const guardedAdapters = new WeakSet<FetchAdapter>();
const guardedFailures = new WeakMap<object, "failed" | "unknown">();

class WriteInterrupted extends Error {
  constructor(readonly reason: unknown) {
    super("Guarded write interrupted");
  }
}
class WriteNotStarted extends Error {
  constructor() {
    super("command.cancelled");
  }
}

const sendWrite = Effect.fn("forgejo.sendWrite")(function* (
  fetchAdapter: FetchAdapter,
  input: RequestInfo | URL,
  init: RequestInit,
  signal: AbortSignal | undefined,
  cancelled: (() => boolean) | undefined,
) {
  const caller = init.signal ?? (input instanceof Request ? input.signal : undefined);
  const abort = signal && caller ? AbortSignal.any([signal, caller]) : (signal ?? caller);
  if (abort?.aborted || cancelled?.()) return yield* Effect.fail(new WriteNotStarted());
  // Once fetch takes a mutation, do not follow redirects, retry or interrupt the Effect runner.
  // The fetch signal can stop waiting for an answer but cannot prove the write did not happen.
  return yield* Effect.tryPromise({
    try: () => fetchAdapter(input, { ...init, redirect: "error", signal: abort ?? null }),
    catch: (error) => new WriteInterrupted(error),
  });
});

/**
 * Wraps state-changing HTTP methods with the one-send transport.
 * @param fetchAdapter Downstream HTTP adapter, called once per admitted write.
 * @param signal Optional invocation signal, passed on to fetch.
 * @param cancelled Optional cancellation check at the send boundary.
 * @returns A fetch adapter leaving reads and preflight calls untouched.
 */
export function guardWrites(
  fetchAdapter: FetchAdapter,
  signal: AbortSignal | undefined = undefined,
  cancelled: (() => boolean) | undefined = undefined,
): FetchAdapter {
  const guarded: FetchAdapter = async (input, init = {}) => {
    const method = init.method ?? (input instanceof Request ? input.method : undefined);
    if (!changesState(method)) return fetchAdapter(input, init);
    const result = await Effect.runPromise(
      sendWrite(fetchAdapter, input, init, signal, cancelled).pipe(Effect.result),
    );
    if (result._tag === "Failure") throw result.failure;
    return result.success;
  };
  guardedAdapters.add(guarded);
  return guarded;
}

/** Fetches one bounded response and classifies infrastructure failures. */
export async function request(
  fetchAdapter: FetchAdapter,
  input: RequestInfo | URL,
  init: RequestInit = {},
  maxBytes = responseReadLimit,
): Promise<TransportResult> {
  let response: Response;
  try {
    response = await fetchAdapter(input, init);
  } catch (error) {
    if (error instanceof WriteNotStarted) throw error;
    if (error instanceof WriteInterrupted) return interrupted(error.reason, true);
    return interrupted(error, false);
  }
  let body: Uint8Array | undefined;
  try {
    body = await readBounded(response, maxBytes);
  } catch (error) {
    // The body is unavailable, but the headers can still establish a definitive rejection.
    return { ...interrupted(error, true), status: response.status };
  }
  if (body === undefined)
    return {
      kind: "too_large",
      message: "Response is larger than this client reads into memory",
      limit: maxBytes,
      bytes: advertisedBytes(response.headers),
      // The body is gone, so the status is all that remains of what the Host was answering.
      // An oversized error page is still oversized, but a caller reading the failure can see
      // that narrowing the request is not what it needs.
      status: response.status,
      transmitted: true,
    };
  return {
    kind: "response",
    response: { status: response.status, headers: response.headers, body },
  };
}

function interrupted(
  error: unknown,
  transmitted: boolean,
): { kind: "cancelled" | "network"; message: string; transmitted: boolean } {
  return error instanceof DOMException && error.name === "AbortError"
    ? { kind: "cancelled", message: "Request cancelled", transmitted }
    : { kind: "network", message: "Request failed", transmitted };
}

/**
 * Reports whether a received response leaves the write result unclear. A 5xx can come from an
 * intermediary that lost the Host response after the write; a success body can be unreadable too.
 * @param status HTTP status from the response received.
 * @param unreadable Whether the successful response body could not be used.
 * @returns Whether the write remains uncertain despite the response status.
 */
export function uncertainWriteResponse(status: number, unreadable = false): boolean {
  return status >= 500 || (unreadable && status >= 200 && status < 300);
}

/**
 * Classifies a gateway failure without changing its public code or default ledger behavior.
 * @param error Original safe gateway failure.
 * @param fetchAdapter Adapter that handled the request.
 * @param init Request whose method distinguishes writes from lookups.
 * @param uncertain Whether the response is unusable rather than a known rejection.
 * @param reached Whether the written request may have reached the Host.
 * @returns The original error, with guarded write metadata kept out of the wire result.
 */
export function markWriteFailure<E>(
  error: E,
  fetchAdapter: FetchAdapter,
  init: RequestInit,
  uncertain: boolean,
  reached = true,
): E {
  if (
    reached &&
    changesState(init.method) &&
    guardedAdapters.has(fetchAdapter) &&
    typeof error === "object" &&
    error !== null
  )
    guardedFailures.set(error, uncertain ? "unknown" : "failed");
  return markTransmitted(error, init, reached);
}

/**
 * Classifies a non-success response from a typed Forgejo gateway.
 * @param status The HTTP response status.
 * @param fetchAdapter Transport that handled the request.
 * @param init Request whose method identifies whether this was a write.
 * @param domainFailure Supplies the gateway's not-found or generic rejection error.
 * @returns A failure retaining the gateway's error code and write certainty.
 */
export function gatewayResponseFailure(
  status: number,
  fetchAdapter: FetchAdapter,
  init: RequestInit,
  domainFailure: (notFound: boolean) => Error,
): Error {
  const error =
    status === 401 || status === 403 ? new Error("auth.required") : domainFailure(status === 404);
  return markWriteFailure(error, fetchAdapter, init, uncertainWriteResponse(status));
}

/**
 * Classifies a failed transfer with the existing domain-specific public code.
 * @param domain Gateway namespace.
 * @param result Transfer failure with possible-transmission evidence.
 * @param fetchAdapter Adapter that handled the request.
 * @param init Request that encountered the failure.
 * @returns A classifiable error for the execution ledger.
 */
export function transferFailure(
  domain: string,
  result: Exclude<TransportResult, { kind: "response" | "too_large" }>,
  fetchAdapter: FetchAdapter,
  init: RequestInit,
): Error {
  return markWriteFailure(
    new Error(`${domain}.${result.kind}`),
    fetchAdapter,
    init,
    result.status === undefined || uncertainWriteResponse(result.status, true),
    result.transmitted,
  );
}

/**
 * Returns the recorded certainty of a guarded write, if it attempted to send.
 * @param error Gateway failure.
 * @returns "failed" for definitive rejection, "unknown" for a write that may have landed,
 * or undefined when no guarded transport classification was recorded.
 */
export function guardedWriteState(error: unknown): "failed" | "unknown" | undefined {
  if (typeof error === "object" && error !== null) return guardedFailures.get(error);
}

/**
 * Keeps a compound write uncertain when the gateway status cannot account for its inner steps.
 * @param error The already-transmitted failure, after unsuccessful or inconclusive reconciliation.
 * @returns The original gateway failure, preserving its public error code and details.
 */
export function keepWriteUnconfirmed(error: unknown): unknown {
  if (typeof error === "object" && error !== null && guardedFailures.has(error))
    guardedFailures.set(error, "unknown");
  return error;
}

/**
 * Reports when a guarded write may have landed but its answer cannot establish the result.
 * @param error A gateway failure.
 * @returns Ledger details for an unknown write, or undefined for a known failure.
 */
export function uncertainWrite(error: unknown): { transmitted: true } | undefined {
  if (guardedWriteState(error) === "unknown") return { transmitted: true };
}

/**
 * Settles a planned effect as a known failure or a write that may have landed.
 * @param effect The planned ledger effect.
 * @param state The recorded certainty of the write.
 * @returns The effect with that state, marked transmitted when unknown.
 */
export function settleEffect(effect: LedgerEffect, state: "failed" | "unknown"): LedgerEffect {
  return state === "unknown"
    ? { ...effect, state, details: { ...effect.details, transmitted: true } }
    : { ...effect, state };
}

/**
 * Keeps future steps planned when the first write of a sequential plan fails.
 * @param error Failure from the first write, or an earlier untransmitted lookup.
 * @param effects Sequential plan; only the first effect could have started.
 * @returns The same error with precise staged ledger effects where applicable.
 */
export function firstWriteFailure(error: unknown, effects: LedgerEffect[]): unknown {
  const [first, ...later] = effects;
  if (!first || later.length === 0 || typeof error !== "object" || error === null) return error;
  const state = guardedWriteState(error);
  if (state === undefined) return error;
  return Object.assign(error, {
    effects: [settleEffect(first, state), ...later],
  });
}

/**
 * Marks a failure raised after possible transmission of a request that changes Host state.
 *
 * A command that fails after its mutation was sent must not report its effects as `planned`, which
 * is the pre-execution state and reads as never attempted; the executor promotes a marked
 * failure's planned effects to `unknown` instead. The mark comes from what the transport actually
 * did, never from which command asked for it.
 *
 * A read is never marked. A failed read changes nothing, so a mutation whose command reads first,
 * to resolve a milestone or a run, still has honestly unattempted effects afterwards.
 *
 * @param error The failure about to be thrown.
 * @param init The request it followed.
 * @param reached Whether the Host received that request; a transport failure carries this, while a
 * failure raised over an answer the Host already sent is transmitted by definition.
 * @returns The same failure, so a call site can throw it directly.
 */
export function markTransmitted<E>(error: E, init: RequestInit, reached = true): E {
  if (reached && changesState(init.method) && typeof error === "object" && error !== null)
    (error as TransmittedFailure).transmitted = true;
  return error;
}
/**
 * Reads an answer the Host has already given, marking any failure that reading raises.
 *
 * Decoding is not the only step that can fail once a mutation has landed. Normalizing an answer
 * into this client's own shape fails the same way and under the same error code, so both belong
 * inside the marked region or a landed mutation reads as never attempted again.
 *
 * @param init The request the answer came from.
 * @param step Work that reads that answer.
 * @param fetchAdapter Adapter that received the answer, when staging write classification.
 * @returns Whatever the step returns.
 */
export function readAnswer<T>(init: RequestInit, step: () => T, fetchAdapter?: FetchAdapter): T {
  try {
    return step();
  } catch (error) {
    throw fetchAdapter
      ? markWriteFailure(error, fetchAdapter, init, true)
      : markTransmitted(error, init);
  }
}
/** Reports whether a request method asks the Host to change its state. */
function changesState(method: string | undefined): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes((method ?? "GET").toUpperCase());
}

/**
 * Fetches one response without reading its body, for content headed straight to a destination.
 *
 * The read bound exists to keep a response out of memory, so content that is never in memory does
 * not need it: the caller pipes this body to an Output store, and the destination filesystem, not
 * this client, bounds it. A caller that buffers instead must use `request`.
 */
export async function requestStream(
  fetchAdapter: FetchAdapter,
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<StreamResult> {
  try {
    const response = await fetchAdapter(input, init);
    return {
      kind: "stream",
      status: response.status,
      headers: response.headers,
      // A bodiless response is an empty stream rather than a missing one, so a caller reads the
      // same shape whatever the Host sent.
      body: response.body ?? emptyStream(),
    };
  } catch (error) {
    // Nothing was read, so this is the send failing rather than an answer going missing.
    return interrupted(error, false);
  }
}

/**
 * Reports an over-limit response as a size failure a caller can act on.
 *
 * Shaped like a selector failure rather than a bare `Error`, so the executor carries the limit and
 * the advertised size through to the caller: a size the Host never advertised reports as null,
 * which still says the answer is past the limit without inventing a number for it.
 *
 * @param domain Error namespace of the gateway that made the request.
 * @param result The transport's own account of the bound it passed.
 * @returns A namespaced, classifiable failure.
 */
export function responseTooLarge(
  domain: string,
  result: { limit: number; bytes: number | null; status: number },
): { code: string; message: string; details: Record<string, unknown> } {
  return {
    code: `${domain}.response_too_large`,
    message: "The Host's response is larger than this client reads into memory",
    details: {
      limit_bytes: result.limit,
      response_bytes: result.bytes,
      // An oversized body under an unhappy status is an error page, not an answer to narrow, so
      // the status travels with the size rather than leaving the recovery below to mislead.
      status: result.status,
      recovery:
        "Narrow the request with page or limit, or retrieve the content with a command that delivers bytes to a file",
    },
  };
}

function emptyStream(): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start: (controller) => controller.close(),
  });
}
function advertisedBytes(headers: Headers): number | null {
  const advertised = headers.get("content-length");
  if (advertised === null) return null;
  const value = Number(advertised);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}
/**
 * Reads one response body up to a bound, refusing past it rather than truncating.
 *
 * A truncated archive or log reads as corrupt rather than as too large, which is exactly the
 * confusion this bound exists to prevent, so nothing partial is ever returned. Reading also stops
 * at the first byte past the bound instead of buffering the whole body and measuring it after, and
 * a Host that advertises a length past the bound is refused before any of it is read, so an
 * oversized response costs the bound rather than its full size.
 *
 * @returns The complete body, or undefined when it is larger than the bound.
 */
async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array | undefined> {
  const advertised = advertisedBytes(response.headers);
  if (advertised !== null && advertised > maxBytes) {
    await abandonBody(response.body);
    return undefined;
  }
  if (!response.body) {
    const buffered = new Uint8Array(await response.arrayBuffer());
    return buffered.byteLength > maxBytes ? undefined : buffered;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await abandonBody(reader);
      return undefined;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/**
 * Decodes one successful REST body, treating an empty body under any success status as bodiless.
 *
 * Forgejo answers several successful mutations with an empty body under a status other than 204,
 * so emptiness, not the status code, decides whether there is anything to decode. A non-empty body
 * that will not parse is still a decode failure.
 *
 * @param body Raw response bytes.
 * @param invalidCode Namespaced error code raised when a non-empty body will not parse.
 * @returns The decoded value, or undefined when the response carries no body.
 */
export function decodeJsonBody<T>(body: Uint8Array, invalidCode: string): T | undefined {
  const text = new TextDecoder().decode(body).trim();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(invalidCode);
  }
}

/** Bounds and sanitizes diagnostics before they enter a public outcome. */
export function boundDiagnostics(diagnostics: Diagnostic[]): Diagnostic[] {
  let total = 0;
  return diagnostics.slice(0, 16).flatMap((item) => {
    const content = item.content
      .replace(/(?:token|authorization|bearer)[=: ]+[^\s,]+/gi, "[REDACTED]")
      .replace(/https?:\/\/[^/\s:@]+:[^@/\s]+@/gi, "https://[REDACTED]@");
    const available = 64 * 1024 - total;
    if (available <= 0) return [];
    const encoded = Buffer.from(content);
    const retained = encoded
      .subarray(0, Math.min(encoded.byteLength, 16 * 1024, available))
      .toString();
    total += Buffer.byteLength(retained);
    return [{ ...item, content: retained, truncated: item.truncated || retained !== content }];
  });
}

/** An advertised Swagger compatibility record retained by a Host profile. */
export type ContractCache = {
  fingerprint: string;
  observed_at: string;
  compatible: boolean;
  missing_operations: string[];
  quarantined: boolean;
};
/** Validates a bounded advertised Swagger subset against the committed manifest. */
export function validateAdvertisedContract(
  document: string,
  expected: Array<{ operation_id: string; method: string; path: string }>,
  now: Date,
): ContractCache {
  if (Buffer.byteLength(document) > responseReadLimit)
    return {
      fingerprint: "",
      observed_at: now.toISOString(),
      compatible: false,
      missing_operations: ["document.too_large"],
      quarantined: true,
    };
  try {
    const source = JSON.parse(document) as {
      paths?: Record<string, Record<string, { operationId?: string }>>;
    };
    const advertised = Object.entries(source.paths ?? {}).flatMap(([path, methods]) =>
      Object.entries(methods).flatMap(([method, operation]) =>
        operation.operationId
          ? [{ operation_id: operation.operationId, method: method.toUpperCase(), path }]
          : [],
      ),
    );
    const compared = compareManifest(expected, advertised);
    return {
      fingerprint: createHash("sha256").update(document).digest("hex"),
      observed_at: now.toISOString(),
      compatible: compared.compatible,
      missing_operations: compared.missing,
      quarantined: !compared.compatible,
    };
  } catch {
    return {
      fingerprint: "",
      observed_at: now.toISOString(),
      compatible: false,
      missing_operations: ["document.invalid"],
      quarantined: true,
    };
  }
}

/** Reports whether a compatible contract cache remains fresh for mutation preflight. */
export function isFresh(cache: ContractCache, now: Date): boolean {
  return (
    cache.compatible && now.getTime() - new Date(cache.observed_at).getTime() <= 24 * 60 * 60 * 1000
  );
}

/** Provides a cancellation seam that makes the first signal observable without exiting tests. */
export function createCancellation(): { cancelled: () => boolean; cancel: () => void } {
  let cancelled = false;
  return {
    cancelled: () => cancelled,
    cancel: () => {
      cancelled = true;
    },
  };
}
