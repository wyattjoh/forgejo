import { chmod, lstat, mkdir, open, rename, unlink } from "node:fs/promises";
import { Effect } from "effect";
import { closeAfterIO, commandIO } from "./effect-read";
import { createHash } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { responseReadLimit, type ContractCache } from "./infrastructure";

/** A cached, validated advertised contract for one normalized Deployment URL. */
export type HostContractCache = {
  url: string;
  swagger: string;
  cache: ContractCache;
};
/** Persistence boundary for bounded advertised Swagger contracts. */
export type HostContractCacheStore = {
  load(url: string): Promise<HostContractCache | undefined>;
  save(entry: HostContractCache): Promise<void>;
  remove(url: string): Promise<void>;
};

/**
 * Resolves the Forgejo XDG cache root, including its test-only absolute override.
 *
 * @param environment Environment values to inspect.
 * @param home Home directory used when XDG_CACHE_HOME is absent.
 * @returns The absolute cache root.
 */
export function forgejoCacheRoot(
  environment: Record<string, string | undefined>,
  home: string,
): string {
  const override = environment.FORGEJO_CACHE_DIR;
  if (override !== undefined) {
    if (!isAbsolute(override)) throw new Error("cache.relative_override");
    return override;
  }
  return join(environment.XDG_CACHE_HOME ?? join(home, ".cache"), "forgejo");
}

/**
 * Creates a permissioned, same-directory atomic contract-cache store.
 *
 * @param root Absolute Forgejo cache root.
 * @returns A contract-cache persistence adapter.
 */
export function createHostContractCacheStore(root: string): HostContractCacheStore {
  const pathFor = (url: string) =>
    join(root, `${createHash("sha256").update(url).digest("hex")}.json`);
  const load = Effect.fn("hostCache.load")(
    function* (url: string) {
      const path = pathFor(url);
      const metadata = yield* commandIO(() => lstat(path));
      yield* Effect.try({
        try: () => assertSafeMetadata(metadata, "cache.unsafe_file"),
        catch: (error) => error,
      });
      const source = yield* commandIO(() => Bun.file(path).text());
      const parsed = yield* Effect.try({
        try: () => JSON.parse(source) as HostContractCache | null,
        catch: () => new Error("cache.corrupt"),
      });
      if (
        !parsed ||
        parsed.url !== url ||
        typeof parsed.swagger !== "string" ||
        !parsed.cache ||
        typeof parsed.cache.fingerprint !== "string"
      )
        return yield* Effect.fail(new Error("cache.corrupt"));
      return parsed;
    },
    Effect.catch((error) => {
      if (isMissing(error)) return Effect.succeed(undefined);
      if (error instanceof Error && error.message.startsWith("cache.")) return Effect.fail(error);
      return Effect.fail(new Error("cache.corrupt"));
    }),
  );
  const save = Effect.fn("hostCache.save")(function* (entry: HostContractCache) {
    if (Buffer.byteLength(entry.swagger) > responseReadLimit)
      return yield* Effect.fail(new Error("cache.too_large"));
    yield* commandIO(() => mkdir(root, { recursive: true, mode: 0o700 }));
    const directory = yield* commandIO(() => lstat(root));
    assertSafeMetadata(directory, "cache.unsafe_directory");
    if (!directory.isDirectory()) return yield* Effect.fail(new Error("cache.unsafe_directory"));
    yield* commandIO(() => chmod(root, 0o700));
    const path = pathFor(entry.url);
    const temporary = join(
      root,
      `.${createHash("sha256").update(path).digest("hex")}.${crypto.randomUUID()}.tmp`,
    );
    const handle = yield* commandIO(() => open(temporary, "wx", 0o600));
    yield* closeAfterIO(
      handle,
      commandIO(() => handle.writeFile(`${JSON.stringify(entry)}\n`)).pipe(
        Effect.andThen(commandIO(() => handle.sync())),
      ),
    );
    yield* commandIO(() => rename(temporary, path));
    yield* commandIO(() => chmod(path, 0o600));
    const directoryHandle = yield* commandIO(() => open(root, "r"));
    yield* closeAfterIO(
      directoryHandle,
      commandIO(() => directoryHandle.sync()),
    );
  });
  return {
    load: (url) => Effect.runPromise(load(url)),
    save: (entry) => Effect.runPromise(save(entry)),
    remove: async (url) => {
      try {
        await unlink(pathFor(url));
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
    },
  };
}

function assertSafeMetadata(metadata: Awaited<ReturnType<typeof lstat>>, code: string): void {
  const owner = process.getuid?.();
  if (metadata.isSymbolicLink() || owner === undefined || metadata.uid !== owner)
    throw new Error(code);
}
function isMissing(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: string }).code === "ENOENT"
  );
}
