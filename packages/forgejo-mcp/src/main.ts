#!/usr/bin/env bun
import { chmod, lstat, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { TaskDatabase } from "./store";
import { readConfig } from "./config";
import { ClerkAuth } from "./clerk-auth";
import { createApp } from "./app";
import { ForgejoEvents } from "./events";

const config = readConfig();
const directory = dirname(config.databasePath);
await mkdir(directory, { recursive: true, mode: 0o700 });
const metadata = await lstat(directory);
if (metadata.isSymbolicLink() || !metadata.isDirectory())
  throw new Error("Unsafe MCP task data directory");
await chmod(directory, 0o700);
try {
  if ((await lstat(config.databasePath)).isSymbolicLink())
    throw new Error("Unsafe MCP task database");
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}
const store = new TaskDatabase(config.databasePath, config.encryptionKey);
await chmod(config.databasePath, 0o600);
const events = config.webhookSecret
  ? new ForgejoEvents({
      forgejoHost: config.forgejoHost,
      webhookSecret: config.webhookSecret,
      log: store.events,
    })
  : undefined;
const handler = createApp(config, new ClerkAuth(config), store.tasks, undefined, events);
const server = Bun.serve({
  hostname: config.listenHost,
  port: config.port,
  idleTimeout: 255,
  fetch: (request) => handler(request),
  error: () => new Response("Internal server error", { status: 500 }),
});
const cleanup = setInterval(() => store.prune(), 60_000);
console.error(`Forgejo MCP listening on ${server.url}; public endpoint ${config.publicUrl}/mcp`);
let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  clearInterval(cleanup);
  const stopped = server.stop();
  events?.close();
  await stopped;
  store.close();
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
