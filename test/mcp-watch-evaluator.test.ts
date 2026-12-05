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

test.each([
  ["a failure", "failure"],
  ["an error", "error"],
] as const)("failFast completes on %s while other checks are pending", (_name, state) => {
  const statuses = [check("build", state), check("test", "pending")];
  const evaluation = evaluateCi(input(statuses, { failFast: true }));
  expect(evaluation.terminal).toBe(true);
  if (!evaluation.terminal) return;
  expect(evaluation.result).toEqual({
    outcome: "failure",
    sha: "abc123",
    failFast: true,
    requiredOnly: false,
    required: [],
    checks: statuses,
    failed: ["build"],
    pending: ["test"],
  });
});

test("failFast keeps working while nothing has failed", () => {
  const evaluation = evaluateCi(
    input([check("build", "success"), check("lint", "warning"), check("test", "pending")], {
      failFast: true,
    }),
  );
  expect(evaluation.terminal).toBe(false);
});

test.each([
  ["statuses are still running", [check("build", "failure"), check("test", "pending")]],
  ["no status has reported yet", []],
] as const)("requiredOnly with no required checks succeeds at once while %s", (_name, statuses) => {
  const evaluation = evaluateCi(input([...statuses], { requiredOnly: true, failFast: true }));
  expect(evaluation.terminal).toBe(true);
  if (!evaluation.terminal) return;
  expect(evaluation.result).toEqual({
    outcome: "success",
    sha: "abc123",
    failFast: true,
    requiredOnly: true,
    required: [],
    checks: [...statuses],
    failed: [],
    pending: [],
  });
});

test.each([
  [
    "an optional failure is listed but does not fail the watch",
    ["build"],
    [check("build", "success"), check("lint", "failure")],
    { terminal: true, outcome: "success", failed: [], pending: [] },
  ],
  [
    "an optional pending check does not hold the watch",
    ["build"],
    [check("build", "failure"), check("slow", "pending")],
    { terminal: true, outcome: "failure", failed: ["build"], pending: [] },
  ],
  [
    "a required check that has not reported is pending",
    ["build", "test"],
    [check("build", "success"), check("lint", "failure")],
    { terminal: false, pending: ["test"] },
  ],
  [
    "required contexts match statuses as globs, like Forgejo's merge check",
    ["ci/*"],
    [check("ci/build", "success"), check("ci/test", "pending"), check("lint", "failure")],
    { terminal: false, pending: ["ci/test"] },
  ],
] as const)("requiredOnly: %s", (_name, required, statuses, expected) => {
  const evaluation = evaluateCi(
    input([...statuses], { requiredOnly: true, required: [...required] }),
  );
  expect(evaluation.terminal).toBe(expected.terminal);
  if (!evaluation.terminal) {
    expect(evaluation.snapshot).toMatchObject({ failed: [], pending: [...expected.pending] });
    return;
  }
  if (!("outcome" in expected)) throw new Error("expected an outcome");
  expect(evaluation.result).toEqual({
    outcome: expected.outcome,
    sha: "abc123",
    failFast: false,
    requiredOnly: true,
    required: [...required],
    checks: [...statuses],
    failed: [...expected.failed],
    pending: [],
  });
});

test("failFast with requiredOnly ignores optional failures and ends on a required one", () => {
  const optional = evaluateCi(
    input([check("lint", "failure"), check("test", "pending")], {
      failFast: true,
      requiredOnly: true,
      required: ["test"],
    }),
  );
  expect(optional.terminal).toBe(false);
  const required = evaluateCi(
    input([check("lint", "failure"), check("test", "error"), check("e2e", "pending")], {
      failFast: true,
      requiredOnly: true,
      required: ["test", "e2e"],
    }),
  );
  expect(required.terminal).toBe(true);
  if (!required.terminal) return;
  expect(required.result).toMatchObject({ outcome: "failure", failed: ["test"], pending: ["e2e"] });
});

test("the waiting message counts required checks that have not reported", () => {
  const evaluation = evaluateCi(
    input([check("build", "success")], { requiredOnly: true, required: ["build", "test"] }),
  );
  if (evaluation.terminal) throw new Error("expected working");
  expect(evaluation.statusMessage).toBe("1 of 2 checks finished on abc123; pending: test");
});

test("required globs support alternatives, classes, wildcards and escapes", () => {
  const statuses = [
    check("build", "success"),
    check("test", "pending"),
    check("e2e-1", "pending"),
    check("e2e-x", "failure"),
    check("a.b", "pending"),
    check("axb", "failure"),
    check("star*", "pending"),
    check("stars", "failure"),
  ];
  const evaluation = evaluateCi(
    input(statuses, {
      requiredOnly: true,
      required: ["{build,test}", "e2e-[0-9]", "a.b", "star\\*"],
    }),
  );
  if (evaluation.terminal) throw new Error("expected working");
  expect(evaluation.snapshot.failed).toEqual([]);
  expect(evaluation.snapshot.pending).toEqual(["test", "e2e-1", "a.b", "star*"]);
});

test("a moved head supersedes even a requiredOnly watch with nothing required", () => {
  const evaluation = evaluateCi(
    input([check("build", "failure")], { requiredOnly: true, failFast: true, headSha: "def456" }),
  );
  expect(evaluation.terminal && evaluation.result).toMatchObject({
    outcome: "superseded",
    superseded_by: "def456",
  });
});

test("requiredOnly with nothing required succeeds rather than reporting no_checks or timeout", () => {
  for (const now of [10 * minute, 30 * minute]) {
    const evaluation = evaluateCi(input([], { requiredOnly: true, now }));
    expect(evaluation.terminal && evaluation.result.outcome).toBe("success");
  }
});

test("a pathological required glob is matched in bounded time", () => {
  const statuses = [check("a".repeat(40), "success")];
  const started = performance.now();
  const evaluation = evaluateCi(
    input(statuses, { requiredOnly: true, required: ["*a".repeat(30) + "*b"] }),
  );
  expect(performance.now() - started).toBeLessThan(200);
  if (evaluation.terminal) throw new Error("expected working");
  expect(evaluation.snapshot.pending).toEqual(["*a".repeat(30) + "*b"]);
});
