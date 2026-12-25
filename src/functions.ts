import {
  Diagnostic,
  parse,
  reservedFunction,
  tex,
  isCondition,
  type Expr,
} from "./parser";
import type { Cell, Doc, Result } from "./model";

const head = /^\s*([A-Za-z]{1,16})\s*(?:\\left\s*)?\(([^()]*)\)\s*(=)?/;
function identity(c: Cell) {
  if (c.kind !== "math" || c.settings.op !== "define") return;
  const m = head.exec(c.source);
  if (!m) return;
  const hasBody = m[3] === "=";
  if (!hasBody && c.source.slice(m[0].length).trim() !== "") return;
  return {
    name: m[1],
    args: m[2]
      .replace(/\\right\s*$/, "")
      .split(/[,;]/)
      .map((v) => v.trim())
      .filter(Boolean),
    offset: m[0].length,
    body: hasBody ? c.source.slice(m[0].length) : "",
    abstract: !hasBody,
  };
}
const greekArg =
  /^\\?(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|omicron|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega)$/;
function signature(c: Cell) {
  const def = identity(c);
  if (!def)
    throw new Diagnostic(
      "함수를 f(x)=x^2+1 또는 미정의 기호 함수 f(x, t) 형태로 정의하세요.",
    );
  if (reservedFunction(def.name))
    throw new Diagnostic(
      "내장 함수 또는 예약 이름을 정의할 수 없습니다.",
      0,
      def.offset,
    );
  const validArg = (a: string) =>
    def.abstract ? /^[a-zA-Z]$/.test(a) || greekArg.test(a) : /^[a-zA-Z]$/.test(a);
  if (
    !def.args.length ||
    def.args.length > 8 ||
    new Set(def.args).size !== def.args.length ||
    def.args.some((a) => !validArg(a))
  )
    throw new Diagnostic(
      def.abstract
        ? "기호 함수의 인수는 서로 다른 기호 1~8개로 지정하세요."
        : "형식 인수는 서로 다른 영문자 1~8개로 지정하세요.",
      0,
      def.offset,
    );
  return def;
}
type References = NonNullable<Cell["uses"]>;
export function dependencies(c: Cell, doc: Doc): References {
  if (c.kind !== "math" || c.settings.op === "data") return [];
  const earlier = new Map<string, string>();
  for (const other of doc.cells) {
    if (other.id === c.id) break;
    const def = identity(other);
    if (def && !earlier.has(def.name) && !reservedFunction(def.name))
      earlier.set(def.name, other.id);
  }
  const sources = [identity(c)?.abstract ? "" : (identity(c)?.body ?? c.source)];
  if (c.settings.op === "substitute") sources.push(c.settings.bindings);
  if (c.settings.op === "contour")
    for (const key of ["bounds", "resolution", "levels", "marker"])
      sources.push(c.settings.options[key] ?? "");
  if (
    c.settings.op === "ode" ||
    c.settings.op === "ivp" ||
    (c.settings.op === "laplace" &&
      c.settings.options.direction === "초기값 문제")
  )
    sources.push(c.settings.options.boundary ?? "");
  const found = new Map<string, string>();
  for (const raw of sources) {
    for (const m of raw.matchAll(
      /(?:\\operatorname\{([a-zA-Z]+)\}|([a-zA-Z]+))\s*(?:\\left\s*)?\(/g,
    )) {
      const name = m[1] ?? m[2];
      const id =
        earlier.get(name) ?? c.uses?.find((u) => u.name === name)?.cell;
      if (id) found.set(name, id);
    }
  }
  return [...found].map(([name, cell]) => ({ name, cell }));
}
export function functionScope(c: Cell, doc?: Doc) {
  const records = doc?.cells ?? [c];
  const defs = new Map<string, Cell>();
  for (const other of records) {
    const def = identity(other);
    if (def && !defs.has(def.name)) defs.set(def.name, other);
  }
  const references = doc ? dependencies(c, doc) : (c.uses ?? []);
  const known = new Set(references.map((d) => d.name));
  let work = 0;
  const expand = (
    e: Expr,
    owner: Cell = c,
    env: Map<string, Expr> = new Map(),
    stack: string[] = [],
    depth = 0,
  ): Expr => {
    if (++work > 4096 || depth > 64)
      throw new Diagnostic(
        "함수 전개가 너무 큽니다. 정의를 나누세요.",
        e.start,
        e.end,
      );
    if (e.op === "sym" && env.has(e.value)) return env.get(e.value) as Expr;
    const args = e.args.map((a) => expand(a, owner, env, stack, depth + 1));
    if (e.op !== "invoke") return { ...e, args };
    if (stack.includes(e.value))
      throw new Diagnostic(
        "함수 순환 · " + [...stack, e.value].join(" → "),
        e.start,
        e.end,
      );
    const source = defs.get(e.value);
    if (!source)
      throw new Diagnostic(
        e.value + " 함수 정의가 삭제되거나 이름이 변경되었습니다.",
        e.start,
        e.end,
      );
    const def = signature(source);
    if (args.length !== def.args.length)
      throw new Diagnostic(
        def.name + " 함수의 인수는 " + def.args.length + "개입니다.",
        e.start,
        e.end,
      );
    if (def.abstract) {
      if (records.indexOf(source) >= records.findIndex((v) => v.id === owner.id))
        throw new Diagnostic(
          def.name + " 함수는 먼저 정의해야 합니다.",
          e.start,
          e.end,
        );
      if (!source.snapshot || source.snapshot.stale)
        throw new Diagnostic(
          def.name + " 정의 셀을 먼저 실행하세요.",
          e.start,
          e.end,
        );
      return { ...e, args };
    }
    // Resolve the body where it was declared. Callers only add names for cycle detection.
    const used = doc ? dependencies(source, doc) : (source.uses ?? []);
    const local = new Set([...stack, def.name, ...used.map((u) => u.name)]);
    const body = parse(def.body, "source", undefined, local);
    if (isCondition(body) || body.op === "and")
      throw new Diagnostic("함수 본문에는 식을 입력하세요.");
    // Arguments are expanded in the caller. Only formal names are bound inside the callee.
    const value = expand(
      body,
      source,
      new Map(def.args.map((a, i) => [a, args[i]])),
      [...stack, def.name],
      depth + 1,
    );
    if (records.indexOf(source) >= records.findIndex((v) => v.id === owner.id))
      throw new Diagnostic(
        def.name + " 함수는 먼저 정의해야 합니다.",
        e.start,
        e.end,
      );
    if (!source.snapshot || source.snapshot.stale)
      throw new Diagnostic(
        def.name + " 정의 셀을 먼저 실행하세요.",
        e.start,
        e.end,
      );
    return { ...value, start: e.start, end: e.end };
  };
  function checked(e: Expr) {
    let size = 0;
    const limit = (a: Expr, n: number) => {
      if (++size > 4096 || n > 64)
        throw new Diagnostic("함수 전개가 너무 큽니다. 정의를 나누세요.");
      for (const arg of a.args) limit(arg, n + 1);
    };
    limit(e, 0);
    return e;
  }
  function definition(): Result {
    const def = signature(c);
    if (defs.get(def.name)?.id !== c.id)
      throw new Diagnostic("이미 정의한 함수 이름입니다.", 0, def.offset);
    if (def.abstract) {
      const local = new Set([...known, def.name]);
      const answer = tex(parse(c.source, "source", undefined, local));
      return {
        kind: "expression",
        title: "기호 함수 선언",
        proof: [
          "미정의 기호 함수입니다. 이후 셀에서 미분·치환·합·적분 안에 합성해 다룰 수 있습니다.",
        ],
        rows: [
          {
            id: "definition",
            status: "expression",
            label: def.name,
            answer,
            conditions: [],
            values: [],
          },
        ],
      };
    }
    const local = new Set([...known, def.name]);
    let body: Expr;
    try {
      body = parse(def.body, "source", undefined, local);
    } catch (error) {
      if (error instanceof Diagnostic)
        throw new Diagnostic(
          error.message,
          error.start + def.offset,
          error.end + def.offset,
        );
      throw error;
    }
    if (isCondition(body) || body.op === "and")
      throw new Diagnostic("등호 뒤에 함수의 식을 입력하세요.", def.offset);
    checked(expand(body, c, new Map(), [def.name]));
    const answer = tex(parse(c.source, "source", undefined, local));
    return {
      kind: "expression",
      title: "함수 정의",
      proof: [
        "이후 셀에서 호출할 수 있습니다. 형식 인수를 한 번에 대체하며 정의역은 호출 시 확인합니다.",
      ],
      rows: [
        {
          id: "definition",
          status: "expression",
          label: def.name,
          answer,
          conditions: [],
          values: [],
        },
      ],
    };
  }
  return {
    known,
    definition,
    resolve: (e: Expr) => (doc && known.size ? checked(expand(e)) : e),
  };
}
