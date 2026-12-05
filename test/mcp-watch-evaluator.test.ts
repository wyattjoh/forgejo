import { expect, test } from "bun:test";
import { evaluateCi, type CiCheck, type CiInput } from "@wyattjoh/forgejo-mcp";

const minute = 60_000;
const check = (context: string, state: string): CiCheck => ({
  context,
  state,
  description: `${context} is ${state}`,
  target_url: `https://forgejo.example/alice/demo/actions/runs/${context}`,
});
const input = (statuses: CiCheck[], overrides: Partial<CiInput> = {}): CiInput => ({
  statuses,
  required: [],
  failFast: false,
  requiredOnly: false,
  pinnedSha: "abc123",
  headSha: "abc123",
  createdAt: 0,
  deadline: 30 * minute,
  now: minute,
  ...overrides,
});

test.each([
  ["no status has reported yet", [], { pending: [] }],
  [
    "a check is still pending",
    [check("build", "success"), check("test", "pending")],
    { pending: ["test"] },
  ],
  [
    "a failure waits for the remaining checks without failFast",
    [check("build", "failure"), check("test", "pending")],
    { pending: ["test"] },
  ],
] as const)("CI keeps working while %s", (_name, statuses, expected) => {
  const evaluation = evaluateCi(input([...statuses]));
  expect(evaluation.terminal).toBe(false);
  if (evaluation.terminal) return;
  expect(evaluation.statusMessage).toBeTruthy();
  expect(evaluation.snapshot.pending).toEqual([...expected.pending]);
});

test.each([
  ["every check succeeded", ["success", "success"], "success", []],
  ["a warning still passes", ["success", "warning"], "success", []],
  ["a failure fails the watch", ["success", "failure"], "failure", ["test"]],
  ["an error fails the watch", ["error", "success"], "failure", ["build"]],
] as const)("CI completes when %s", (_name, [build, testState], outcome, failed) => {
  const evaluation = evaluateCi(input([check("build", build), check("test", testState)]));
  expect(evaluation.terminal).toBe(true);
  if (!evaluation.terminal) return;
  expect(evaluation.result).toEqual({
    outcome,
    sha: "abc123",
    failFast: false,
    requiredOnly: false,
    required: [],
    checks: [check("build", build), check("test", testState)],
    failed: [...failed],
    pending: [],
  });
});

test("the waiting message names the pinned commit and what is still pending", () => {
  const empty = evaluateCi(input([]));
  if (empty.terminal) throw new Error("expected working");
  expect(empty.statusMessage).toContain("abc123");
  const running = evaluateCi(input([check("build", "success"), check("test", "pending")]));
  if (running.terminal) throw new Error("expected working");
  expect(running.statusMessage).toBe("1 of 2 checks finished on abc123; pending: test");
});

test("a moved head supersedes the watch whatever the pinned commit's checks say", () => {
  const evaluation = evaluateCi(
    input([check("build", "pending")], { headSha: "def456", now: 2 * minute }),
  );
  expect(evaluation).toEqual({
    terminal: true,
    result: {
      outcome: "superseded",
      sha: "abc123",
      superseded_by: "def456",
      failFast: false,
      requiredOnly: false,
      required: [],
      checks: [check("build", "pending")],
      failed: [],
      pending: ["build"],
    },
  });
});

test.each([
  ["just before the ten-minute grace", [], 10 * minute - 1, 30, false],
  ["at the ten-minute grace", [], 10 * minute, 30, true],
  ["at a shorter timeout's grace", [], 5 * minute, 5, true],
  [
    "after the grace when a check has reported",
    [check("build", "pending")],
    11 * minute,
    30,
    false,
  ],
] as const)("no_checks %s", (_name, statuses, now, timeoutMinutes, ended) => {
  const evaluation = evaluateCi(input([...statuses], { now, deadline: timeoutMinutes * minute }));
  expect(evaluation.terminal).toBe(ended);
  if (!evaluation.terminal) return;
  expect(evaluation.result).toMatchObject({ outcome: "no_checks", checks: [], pending: [] });
});

test.each([
  ["just before the deadline", 30 * minute - 1, false],
  ["at the deadline", 30 * minute, true],
  ["past the deadline", 45 * minute, true],
] as const)("a pending check times out %s", (_name, now, ended) => {
  const statuses = [check("build", "success"), check("test", "pending")];
  const evaluation = evaluateCi(input(statuses, { now }));
  expect(evaluation.terminal).toBe(ended);
  if (!evaluation.terminal) return;
  expect(evaluation.result).toEqual({
    outcome: "timeout",
    sha: "abc123",
    failFast: false,
    requiredOnly: false,
    required: [],
    checks: statuses,
    failed: [],
    pending: ["test"],
  });
});

test("finished checks at the deadline report their outcome rather than a timeout", () => {
  const evaluation = evaluateCi(input([check("build", "success")], { now: 30 * minute }));
  expect(evaluation.terminal && evaluation.result.outcome).toBe("success");
});
