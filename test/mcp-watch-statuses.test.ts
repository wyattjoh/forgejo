import { expect, test } from "bun:test";
import { collectStatuses } from "../packages/forgejo-mcp/src/watch";

const statuses = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ context: `ci/${from + i}` }));

/** A server that caps every page at `cap` items, whatever limit was asked for. */
const server = (total: number, cap: number) => async (page: number) =>
  statuses((page - 1) * cap, Math.max(0, Math.min(cap, total - (page - 1) * cap)));

test("statuses are all collected when the server caps pages below the requested size", async () => {
  const all = await collectStatuses(server(40, 30), 50);
  expect(all).toHaveLength(40);
});

test("statuses are all collected at the default page size", async () => {
  expect(await collectStatuses(server(120, 50), 50)).toHaveLength(120);
});

test("a single short page ends the paging after an empty confirmation page", async () => {
  expect(await collectStatuses(server(3, 50), 50)).toHaveLength(3);
});
