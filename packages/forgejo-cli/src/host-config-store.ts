import { chmod, lstat, mkdir, open, rename } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { Effect } from "effect";
import { closeAfterIO, commandIO } from "@wyattjoh/forgejo/internal/effect-read";
import {
  parseHostConfig,
  type HostConfig,
  type HostProfileStore,
} from "@wyattjoh/forgejo/internal/host-session";

const encoder = new TextEncoder();

/**
 * Resolves the Forgejo XDG configuration root, including its test-only absolute override.
 *
 * @param environment Environment values to inspect.
 * @param home Home directory used when XDG_CONFIG_HOME is absent.
 * @returns The absolute configuration root.
 */
export function forgejoConfigRoot(
  environment: Record<string, string | undefined>,
  home: string,
): string {
  const override = environment.FORGEJO_CONFIG_DIR;
  if (override !== undefined) {
    if (!isAbsolute(override)) throw new Error("config.relative_override");
    return override;
  }
  return join(environment.XDG_CONFIG_HOME ?? join(home, ".config"), "forgejo");
}

/**
 * Creates the strict, permissioned, same-directory atomic Host profile store.
 *
 * @param root Absolute Forgejo configuration root.
 * @returns A Host profile persistence adapter.
 */
export function createHostConfigStore(root: string): HostProfileStore {
  const path = join(root, "config.json");
  const load = Effect.fn("hostConfig.load")(
    function* (): Effect.fn.Return<HostConfig, unknown> {
      const metadata = yield* commandIO(() => lstat(path));
      assertSafeMetadata(metadata, "config.unsafe_file");
      return yield* Effect.tryPromise({
        try: async () => parseHostConfig(await Bun.file(path).text()),
        catch: () => new Error("config.corrupt"),
      });
    },
    Effect.catch((error) =>
      isMissing(error)
        ? Effect.succeed({ schema_version: 1 as const, hosts: [] })
        : Effect.fail(error),
    ),
  );
  const save = Effect.fn("hostConfig.save")(function* (config: HostConfig) {
    yield* commandIO(() => mkdir(root, { recursive: true, mode: 0o700 }));
    const directory = yield* commandIO(() => lstat(root));
    assertSafeMetadata(directory, "config.unsafe_directory");
    if (!directory.isDirectory()) return yield* Effect.fail(new Error("config.unsafe_directory"));
    yield* commandIO(() => chmod(root, 0o700));
    const temporary = join(dirname(path), `.config.${crypto.randomUUID()}.tmp`);
    const handle = yield* commandIO(() => open(temporary, "wx", 0o600));
    yield* closeAfterIO(
      handle,
      commandIO(() =>
        handle.writeFile(encoder.encode(`${JSON.stringify(config, null, 2)}\n`)),
      ).pipe(Effect.andThen(commandIO(() => handle.sync()))),
    );
    yield* commandIO(() => rename(temporary, path));
    const rootHandle = yield* commandIO(() => open(root, "r"));
    yield* closeAfterIO(
      rootHandle,
      commandIO(() => rootHandle.sync()),
    );
  });
  return {
    load: () => Effect.runPromise(load()),
    save: (config) => Effect.runPromise(save(config)),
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
