/** One commit status as watch_pr reports it. */
export type CiCheck = {
  context: string;
  state: string;
  description: string | null;
  target_url: string | null;
};
export type CiOutcome = "success" | "failure" | "superseded" | "no_checks" | "timeout";
/** Everything the evaluator decides from; times are epoch milliseconds so tests control the clock. */
export type CiInput = {
  statuses: CiCheck[];
  required: string[];
  failFast: boolean;
  requiredOnly: boolean;
  pinnedSha: string;
  headSha: string;
  createdAt: number;
  deadline: number;
  now: number;
};
/** The completed watch_pr result contract. */
export type CiResult = {
  outcome: CiOutcome;
  sha: string;
  superseded_by?: string;
  failFast: boolean;
  requiredOnly: boolean;
  required: string[];
  checks: CiCheck[];
  failed: string[];
  pending: string[];
};
export type CiSnapshot = Omit<CiResult, "outcome">;
export type CiEvaluation =
  | { terminal: true; result: CiResult }
  | { terminal: false; statusMessage: string; snapshot: CiSnapshot };
/** What the outcome rules see: the snapshot plus the considered checks it was built from. */
export type CiView = { input: CiInput; snapshot: CiSnapshot; considered: CiCheck[] };
/** A rule ends the watch by naming an outcome, optionally with extra result fields. */
export type CiRule = (
  view: CiView,
) => { outcome: CiOutcome; extra?: Partial<CiResult> } | undefined;

const failedStates = new Set(["failure", "error"]);
const minute = 60_000;
/** How long a commit may go without any status before the watch reports no_checks. */
const noChecksGrace = (input: CiInput) => Math.min(10 * minute, input.deadline - input.createdAt);
/** "pending" is the only state the Host still revises, matching the core `pr checks` reading. */
const isPending = (check: CiCheck) => check.state === "pending";

/** The checks that decide the outcome; every status is listed in `checks` regardless. */
function considered(input: CiInput): CiCheck[] {
  if (!input.requiredOnly) return input.statuses;
  const patterns = input.required.map((context) => ({ context, matcher: glob(context) }));
  const matched = input.statuses.filter((check) =>
    patterns.some(({ matcher }) => matcher(check.context)),
  );
  // Forgejo holds a merge as pending while a required context has no status yet.
  const missing = patterns
    .filter(({ matcher }) => !input.statuses.some((check) => matcher(check.context)))
    .map(({ context }) => ({ context, state: "pending", description: null, target_url: null }));
  return [...matched, ...missing];
}

type GlobToken = { star: true } | { star?: false; test: (char: string) => boolean };
/** Bounds on what a repository admin can make the shared server match: pattern, context, alternatives. */
const maxPatternLength = 200;
const maxContextLength = 256;
const maxAlternatives = 16;

/**
 * Forgejo's required contexts are globs: `*`, `?`, `[...]`, `[!...]`, `{a,b}` and `\\` escapes.
 * They are matched without a regular expression, whose `.*` runs backtrack exponentially.
 */
function glob(pattern: string): (context: string) => boolean {
  const literal = (context: string) => context === pattern;
  if (pattern.length > maxPatternLength) return literal;
  let alternatives: GlobToken[][];
  try {
    alternatives = parseGlob(pattern);
  } catch {
    // Forgejo skips a context that does not compile; matching it literally is the closest reading.
    return literal;
  }
  return (context) =>
    context.length <= maxContextLength
      ? alternatives.some((tokens) => matchTokens(tokens, context))
      : literal(context);
}

/** Expands brace alternatives into token lists; throws on an unclosed brace or too many branches. */
function parseGlob(pattern: string): GlobToken[][] {
  let index = 0;
  const group = (nested: boolean): GlobToken[][] => {
    const done: GlobToken[][] = [];
    let current: GlobToken[][] = [[]];
    const push = (token: GlobToken) => current.forEach((tokens) => tokens.push(token));
    const literal = (char: string) => push({ test: (other) => other === char });
    while (index < pattern.length) {
      const char = pattern[index++]!;
      if (char === "\\" && index < pattern.length) literal(pattern[index++]!);
      else if (char === "*") push({ star: true });
      else if (char === "?") push({ test: () => true });
      else if (char === "{") {
        const inner = group(true);
        current = current.flatMap((head) => inner.map((tail) => [...head, ...tail]));
        if (current.length > maxAlternatives) throw new Error("too many alternatives");
      } else if (char === "}" && nested) {
        done.push(...current);
        return done;
      } else if (char === "," && nested) {
        done.push(...current);
        current = [[]];
      } else if (char === "[" && pattern.indexOf("]", index + 1) !== -1) {
        const end = pattern.indexOf("]", index + 1);
        const body = pattern.slice(index, end);
        const negated = body.startsWith("!");
        const set = new RegExp(
          `[${negated ? "^" : ""}${(negated ? body.slice(1) : body).replace(/[\\\]^]/g, "\\$&")}]`,
          "s",
        );
        push({ test: (other) => set.test(other) });
        index = end + 1;
      } else literal(char);
    }
    if (nested) throw new Error("unclosed brace");
    done.push(...current);
    return done;
  };
  return group(false);
}

/** Wildcard matching with a single backtrack point, so it runs in polynomial time. */
function matchTokens(tokens: GlobToken[], text: string): boolean {
  let token = 0,
    char = 0,
    star = -1,
    resume = 0;
  while (char < text.length) {
    const current = tokens[token];
    if (current?.star) {
      star = token++;
      resume = char;
    } else if (current && current.test(text[char]!)) {
      token++;
      char++;
    } else if (star !== -1) {
      token = star + 1;
      char = ++resume;
    } else return false;
  }
  while (tokens[token]?.star) token++;
  return token === tokens.length;
}

/** Rules run in order; the first one that answers ends the watch. */
const rules: CiRule[] = [
  ({ input }) =>
    input.headSha !== input.pinnedSha
      ? { outcome: "superseded", extra: { superseded_by: input.headSha } }
      : undefined,
  // Nothing is required, so nothing blocks the merge: done, with every status still listed.
  ({ input }) =>
    input.requiredOnly && !input.required.length ? { outcome: "success" } : undefined,
  ({ input, snapshot }) =>
    input.failFast && snapshot.failed.length ? { outcome: "failure" } : undefined,
  ({ considered, snapshot }) =>
    considered.length && !snapshot.pending.length
      ? { outcome: snapshot.failed.length ? "failure" : "success" }
      : undefined,
  ({ input }) =>
    !input.statuses.length && input.now >= input.createdAt + noChecksGrace(input)
      ? { outcome: "no_checks" }
      : undefined,
  ({ input }) => (input.now >= input.deadline ? { outcome: "timeout" } : undefined),
];

/** Decides a watch's state from one reading of the pinned commit's statuses, without I/O. */
export function evaluateCi(input: CiInput): CiEvaluation {
  const checks = considered(input);
  const snapshot: CiSnapshot = {
    sha: input.pinnedSha,
    failFast: input.failFast,
    requiredOnly: input.requiredOnly,
    required: input.required,
    checks: input.statuses,
    failed: checks.filter((check) => failedStates.has(check.state)).map(({ context }) => context),
    pending: checks.filter(isPending).map(({ context }) => context),
  };
  const view = { input, snapshot, considered: checks };
  for (const rule of rules) {
    const decided = rule(view);
    if (decided)
      return {
        terminal: true,
        result: { outcome: decided.outcome, ...snapshot, ...decided.extra },
      };
  }
  return { terminal: false, statusMessage: progress(view), snapshot };
}

function progress({ input, snapshot, considered }: CiView): string {
  if (!considered.length) return `Waiting for checks to report on ${input.pinnedSha}`;
  const finished = considered.length - snapshot.pending.length;
  return `${finished} of ${considered.length} checks finished on ${input.pinnedSha}; pending: ${snapshot.pending.join(", ")}`;
}
