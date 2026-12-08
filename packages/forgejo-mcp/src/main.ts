#!/usr/bin/env bun
import { BunRuntime } from "@effect/platform-bun";
import { Cause, Effect, Exit, Runtime } from "effect";
import { chmod, lstat, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { TaskDatabase } from "./store";
import { readConfig } from "./config";
import { ClerkAuth } from "./clerk-auth";
import { createApp } from "./app";

const prepareDatabasePath = Effect.fn("forgejo-mcp.prepareDatabasePath")(function* (path: string) {
  const directory = dirname(path);
  yield* Effect.tryPromise(() => mkdir(directory, { recursive: true, mode: 0o700 }));
  const metadata = yield* Effect.tryPromise(() => lstat(directory));
  if (metadata.isSymbolicLink() || !metadata.isDirectory())
    return yield* Effect.fail(new Error("Unsafe MCP task data directory"));
  yield* Effect.tryPromise(() => chmod(directory, 0o700));
  const database = yield* Effect.tryPromise({
    try: () => lstat(path),
    catch: (error) => error,
  }).pipe(
    Effect.catchIf(
      (error) => error instanceof Error && "code" in error && error.code === "ENOENT",
      () => Effect.succeed(undefined),
    ),
  );
  if (database?.isSymbolicLink()) return yield* Effect.fail(new Error("Unsafe MCP task database"));
});

const serve = Effect.gen(function* () {
  const config = yield* Effect.try(readConfig);
  yield* prepareDatabasePath(config.databasePath);
  const store = yield* Effect.acquireRelease(
    Effect.try(() => new TaskDatabase(config.databasePath, config.encryptionKey)),
    (database) => Effect.sync(() => database.close()),
  );
  yield* Effect.tryPromise(() => chmod(config.databasePath, 0o600));
  const handler = yield* Effect.acquireRelease(
    Effect.sync(() => createApp(config, new ClerkAuth(config), store.tasks)),
    (app) => Effect.promise(() => app.dispose()),
  );
  const server = yield* Effect.acquireRelease(
    Effect.try(() =>
      Bun.serve({
        hostname: config.listenHost,
        port: config.port,
        idleTimeout: 255,
        fetch: (request) => handler(request),
        error: () => new Response("Internal server error", { status: 500 }),
      }),
    ),
    (server) => Effect.promise(() => server.stop()),
  );
  console.error(`Forgejo MCP listening on ${server.url}; public endpoint ${config.publicUrl}/mcp`);
  // Interrupt pruning first, then drain HTTP before disposing the app and closing SQLite.
  yield* Effect.sleep("1 minute").pipe(
    Effect.andThen(Effect.sync(() => store.prune())),
    Effect.forever,
  );
});

BunRuntime.runMain(Effect.scoped(serve), {
  teardown: (exit, done) =>
    // SIGTERM and SIGINT have historically meant a successful, graceful shutdown.
    Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
      ? done(0)
      : Runtime.defaultTeardown(exit, done),
});
