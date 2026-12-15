import type { Expr } from "./parser";

type Fraction = { n: bigint; d: bigint };
type Range = {
  lower?: Fraction;
  upper?: Fraction;
  openLeft: boolean;
  openRight: boolean;
  integer: boolean;
  excluded: Fraction[];
};

// Only compare constant literals and ratios here. Symbolic conditions stay in the worker request.
function literal(e: Expr): Fraction | undefined {
  if (e.op === "num") {
    const [a, b = ""] = e.value.split(".");
    return { n: BigInt(a + b), d: 10n ** BigInt(b.length) };
  }
  if (e.op === "neg") {
    const v = literal(e.args[0]);
    if (v) return { ...v, n: -v.n };
  }
  if (e.op === "/") {
    const a = literal(e.args[0]),
      b = literal(e.args[1]);
    if (a && b && b.n !== 0n) {
      const sign = b.n < 0n ? -1n : 1n;
      return { n: sign * a.n * b.d, d: sign * a.d * b.n };
    }
  }
}
function compare(a: Fraction, b: Fraction) {
  return a.n * b.d - b.n * a.d;
}
function floor({ n, d }: Fraction) {
  return n / d - (n < 0n && n % d !== 0n ? 1n : 0n);
}
function empty(r: Range) {
  const { lower: a, upper: b } = r;
  if (!a || !b) return false;
  const order = compare(a, b);
  if (order > 0n) return true;
  if (
    order === 0n &&
    (r.openLeft || r.openRight || r.excluded.some((t) => compare(a, t) === 0n))
  )
    return true;
  if (!r.integer) return false;
  const first = floor(a) + (r.openLeft || a.n % a.d !== 0n ? 1n : 0n);
  const last = floor(b) - (r.openRight && b.n % b.d === 0n ? 1n : 0n);
  const excluded = new Set(
    r.excluded
      .filter((t) => t.n % t.d === 0n)
      .map((t) => t.n / t.d)
      .filter((v) => v >= first && v <= last),
  );
  return last - first + 1n <= BigInt(excluded.size);
}
export function conflict(conditions: Expr[]) {
  const ranges = new Map<string, Range>();
  for (const e of conditions) {
    let [a, b] = e.args;
    let op = e.op;
    if (a.op !== "sym" && b?.op === "sym") {
      [a, b] = [b, a];
      op = { "<": ">", ">": "<", "<=": ">=", ">=": "<=" }[op] ?? op;
    }
    if (a.op !== "sym") continue;
    const r: Range = ranges.get(a.value) ?? {
      openLeft: false,
      openRight: false,
      excluded: [],
      integer: false,
    };
    ranges.set(a.value, r);
    if (op === "integer") {
      r.integer = true;
      continue;
    }
    const v = literal(b);
    if (!v) continue;
    if (op === "!=") r.excluded.push(v);
    if (
      [">", ">=", "="].includes(op) &&
      (!r.lower ||
        compare(v, r.lower) > 0n ||
        (compare(v, r.lower) === 0n && op === ">"))
    ) {
      r.lower = v;
      r.openLeft = op === ">";
    }
    if (
      ["<", "<=", "="].includes(op) &&
      (!r.upper ||
        compare(v, r.upper) < 0n ||
        (compare(v, r.upper) === 0n && op === "<"))
    ) {
      r.upper = v;
      r.openRight = op === "<";
    }
  }
  return [...ranges.values()].some(empty);
}
