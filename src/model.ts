import { functionScope, dependencies } from "./functions";
import { dataResult } from "./dataset";
import { dynamics, optionValues } from "./options";
import { conflict } from "./assumptions";
import { shapes, declaration } from "./shapes";
import { z } from "zod";
import {
  parse,
  type Expr,
  names,
  items,
  Diagnostic,
  isCondition,
  display,
} from "./parser";
export const engine = "SymPy 1.13.3 · mpmath 1.3.0 · 가온셈 0.57.0";
export const commands = {
  exact: "정확히 계산",
  evaluate: "식 평가·전개",
  transform: "목적별 변환",
  verify: "동치 검증",
  contour: "등고선·영역",
  surface: "함수 곡면·단면",
  sweep: "매개변수 반복 표",
  define: "함수 정의",
  heat: "막대 열방정식",
  control: "전달함수·보드 선도",
  dft: "이산 푸리에·스펙트럼",
  fourier: "푸리에 급수·변환",
  laplace: "라플라스 변환",
  mle: "최대우도 추정",
  ols: "선형회귀·HC1",
  test: "가설검정·신뢰구간",
  stats: "기술통계·상관",
  moments: "기댓값·분산·공분산",
  distribution: "확률분포·분위수",
  data: "CSV·표 자료",
  bellman: "벨만 가치·정책",
  recurrence: "차분방정식",
  ode: "상미분방정식",
  ivp: "초기값 수치해",
  phase: "평형점·위상도",
  root: "수치 근 찾기",
  inequality: "부등식 풀이",
  svd: "특이값·의사역행렬",
  decompose: "LU·QR 분해",
  eigen: "고유값·대각화",
  basis: "기저와 차원",
  matrix: "행렬식·역행렬·랭크",
  complex: "복소수 분석",
  simplify: "단순화",
  expand: "전개",
  factor: "인수분해",
  substitute: "대입",
  diff: "미분",
  implicit: "음함수 미분",
  integrate: "부정적분",
  definite: "정적분",
  multiple: "반복 적분",
  taylor: "테일러 전개",
  sum: "합과 급수",
  statics: "비교정태·탄력성",
  limit: "극한",
  gradient: "그래디언트",
  differential: "전미분",
  jacobian: "야코비안",
  hessian: "헤시안",
  solve: "방정식 풀기",
  reduce: "조건·매개변수 해석",
  kkt: "KKT 조건",
  minimize: "최소화",
  maximize: "최대화",
  numeric: "근삿값",
  plot: "그래프",
} as const;
export type Op = keyof typeof commands;
const str = z.string().max(16384);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const condition = z.strictObject({
  origin: z.enum(["domain", "branch", "assumption"]),
  latex: str,
  source: str,
});
const value = z.strictObject({ id, label: str, latex: str, source: str });
const sample = z.strictObject({
  columns: z.array(z.string().min(1).max(80)).min(1).max(20),
  used: z.array(z.number().int().positive().max(200)).max(200),
  excluded: z.array(z.number().int().positive().max(200)).max(200),
});
const row = z.strictObject({
  sample: sample.optional(),
  id,
  answer: str,
  label: str,
  conditions: z.array(condition),
  values: z.array(value),
  details: z.array(value).optional(),
  status: z.enum([
    "expression",
    "complete",
    "partial",
    "unresolved",
    "undefined",
    "inapplicable",
    "optimal",
    "infeasible",
    "unbounded",
    "limit",
    "undecided",
  ]),
  region: z
    .strictObject({
      axis0: str,
      axis1: str,
      lo0: str,
      lo1: str,
      hi0: str,
      hi1: str,
    })
    .optional(),
  truncated: z.boolean().optional(),
  approximate: z
    .strictObject({
      decimal: str,
      digits: z.number().int().positive(),
      guaranteed: z.boolean(),
    })
    .optional(),
});
const finite = z.number().finite();
const pair = z.tuple([finite, finite]);
const graph = z.strictObject({
  x: pair,
  y: pair,
  paths: z.array(str.regex(/^[ML0-9.,\s-]*$/)),
  original: z.array(str.regex(/^[ML0-9.,\s-]*$/)),
  holes: z.array(pair),
  optima: z.array(pair).optional(),
  breaks: z.array(finite),
  points: z.array(z.tuple([finite, finite, finite.nullable()])),
  uncertain: z.boolean(),
});
const chart = z
  .strictObject({
    labels: z.array(str).min(2).max(32),
    rows: z.array(z.array(finite).max(32)).min(1).max(2001),
    discrete: z.boolean().optional(),
    logX: z.boolean().optional(),
    breaks: z.array(z.number().int().min(1).max(2000)).optional(),
  })
  .refine((c) =>
    c.rows.every((r) => r.length === c.labels.length && (!c.logX || r[0] > 0)),
  );
export type Chart = z.infer<typeof chart>;
const quad = z.tuple([finite, finite, finite, finite]);
const plane = z.strictObject({
  axes: z.tuple([str, str]),
  range: quad.refine(([a, b, c, d]) => a < b && c < d),
  arrows: z.array(quad).max(1000),
  points: z.array(pair).max(200),
  curves: z
    .array(
      z.strictObject({ label: str, points: z.array(pair).min(1).max(5000) }),
    )
    .max(100),
});
export type Plane = z.infer<typeof plane>;
const field = z
  .strictObject({
    axes: z.tuple([str, str]),
    range: quad.refine(([a, b, c, d]) => a < b && c < d),
    n: z.number().int().min(8).max(80),
    hasHeight: z.boolean().optional(),
    heights: z.array(z.array(finite.nullable()).max(81)).max(81),
    blocked: z.array(z.number().int().min(0).max(6399)).max(6400),
    layers: z
      .array(
        z.strictObject({
          label: str,
          kind: z.enum(["open", "closed", "level", "equation"]),
          segments: z.array(quad).max(30000),
        }),
      )
      .max(20),
    region: z.array(z.array(pair).min(3).max(20)).max(6400),
    markers: z.array(z.strictObject({ label: str, at: pair })).max(10),
  })
  .refine(
    (f) =>
      f.heights.length === f.n + 1 &&
      f.heights.every((r) => r.length === f.n + 1) &&
      f.blocked.every((i) => i < f.n * f.n),
  );
export type FieldPlot = z.infer<typeof field>;
export const resultSchema = z.strictObject({
  field: field.optional(),
  kind: z.enum(["expression", "solution", "numeric", "plot", "optimization"]),
  title: str,
  rows: z.array(row).min(1),
  explore: row.optional(),
  proof: z.array(str),
  report: z
    .strictObject({
      headers: z.array(str).min(1).max(32),
      rows: z.array(z.array(str).max(32)).max(2001),
    })
    .refine((t) => t.rows.every((r) => r.length === t.headers.length))
    .optional(),
  heat: z
    .strictObject({
      positions: z.array(finite).min(3).max(101),
      times: z.array(finite).min(2).max(101),
      values: z.array(z.array(finite).max(101)).max(101),
    })
    .refine(
      (h) =>
        h.values.length === h.times.length &&
        h.values.every((r) => r.length === h.positions.length),
    )
    .optional(),
  graph: graph.optional(),
  chart: chart.optional(),
  charts: z.array(chart).max(6).optional(),
  plane: plane.optional(),
});
const snapshot = z.strictObject({
  id,
  version: str,
  result: resultSchema,
  stale: z.boolean(),
});
const ref = z.strictObject({ cell: id, result: id, branch: id, value: id });
const slider = z.strictObject({ min: str, max: str, step: str, current: str });
const settings = z.strictObject({
  op: z.enum(Object.keys(commands) as [Op, ...Op[]]),
  system: z.enum(["real", "complex"]).default("real"),
  vars: z.array(str),
  options: z.record(str, str).default({}),
  assume: str,
  bindings: str,
  digits: z.number().int(),
  order: z.number().int(),
  constraints: str,
  table: z.record(str, declaration).default({}),
  xmin: str,
  xmax: str,
  ymin: str,
  ymax: str,
  data: str,
  sliders: z.record(str, slider),
  original: str,
});
const camera = z.strictObject({
  angle: z.number().min(0).max(360),
  tilt: z.number().min(5).max(85),
  zoom: z.number().min(0.5).max(2.5),
  axis: z.enum(["x", "y"]),
  position: z.number().min(0).max(1),
});
export type Camera = z.infer<typeof camera>;
const cellSchema = z.strictObject({
  camera: camera.optional(),
  id,
  label: z.string().max(120).optional(),
  rev: z.number().int().nonnegative(),
  kind: z.enum(["math", "text"]),
  source: str,
  settings,
  inherited: z.array(condition),
  related: z.array(value).optional(),
  sample: sample.optional(),
  ref: ref.optional(),
  copiedFrom: id.optional(),
  uses: z
    .array(
      z.strictObject({ name: z.string().regex(/^[a-zA-Z]{1,16}$/), cell: id }),
    )
    .max(200)
    .optional(),
  missing: z.boolean().optional(),
  snapshot: snapshot.optional(),
  approx: z.boolean(),
  visual: z.boolean(),
  heatFrame: z.number().int().min(0).max(100).optional(),
  reviewCalls: z.boolean().optional(),
});
export const cellLimit = 200;
const docSchema = z.strictObject({
  format: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  name: str,
  cells: z.array(cellSchema).min(1).max(cellLimit),
});
export type Doc = z.infer<typeof docSchema>;
export type Cell = z.infer<typeof cellSchema>;
export type Settings = z.infer<typeof settings>;
export type Result = z.infer<typeof resultSchema>;
export type Row = z.infer<typeof row>;
export type Value = z.infer<typeof value>;
export type Graph = z.infer<typeof graph>;
export type Slider = z.infer<typeof slider>;
export const defaultSlider: Slider = {
  min: "0",
  max: "3",
  step: "0.5",
  current: "",
};
export function cell(
  source = "",
  opts: Partial<Settings> = {},
  kind: Cell["kind"] = "math",
): Cell {
  return {
    id: crypto.randomUUID(),
    rev: 0,
    kind,
    source,
    settings: {
      op: "exact",
      system: "real",
      vars: [],
      options: {},
      assume: "",
      bindings: "",
      digits: 10,
      order: 1,
      constraints: "",
      table: {},
      xmin: "-3",
      xmax: "4",
      ymin: "",
      ymax: "",
      data: "",
      sliders: {},
      original: "",
      ...opts,
    },
    inherited: [],
    approx: false,
    visual: false,
  };
}
export function documentFile(cells = [cell()], name = "제목 없는 문서"): Doc {
  return { format: 3, name, cells };
}
export const byteLimit = 5 * 1024 * 1024;
function branchesOf(res: Result) {
  return res.explore ? [...res.rows, res.explore] : res.rows;
}
function validateCondition(
  t: Cell["inherited"][number],
  declared?: ReadonlySet<string>,
) {
  if (!isCondition(parse(t.source, "source", undefined, declared)))
    throw Error("지원하지 않는 조건입니다.");
}
// In v1, both Greek pi and MathLive's exponentialE were assignable symbols.
function migrateSymbols(doc: Doc) {
  const convert = (s: string) =>
    s
      .replace(/\\pi(?![a-zA-Z])|π/g, "\\varpi ")
      .replace(/\\exponentialE/g, "e");
  const rewrite = (v: { source: string }) => {
    v.source = convert(v.source);
  };
  for (const c of doc.cells) {
    if (c.kind === "text") continue;
    rewrite(c);
    for (const key of [
      "assume",
      "bindings",
      "constraints",
      "original",
    ] as const)
      c.settings[key] = convert(c.settings[key]);
    for (const d of Object.values(c.settings.table)) d.value = convert(d.value);
    c.inherited.forEach(rewrite);
    c.related?.forEach(rewrite);
    if (c.snapshot)
      for (const r of branchesOf(c.snapshot.result)) {
        r.conditions.forEach(rewrite);
        r.values.forEach(rewrite);
        r.details?.forEach(rewrite);
      }
  }
  doc.format = 2;
}
export function loadDocument(raw: string) {
  if (new Blob([raw]).size > byteLimit)
    throw Error("문서는 5 MB까지 열 수 있습니다.");
  const input = JSON.parse(raw);
  if (Array.isArray(input?.cells) && input.cells.length > cellLimit)
    throw Error(`문서 하나에 셀을 ${cellLimit}개까지 담을 수 있습니다.`);
  const parsed = docSchema.safeParse(input);
  if (!parsed.success) throw Error("문서 형식 또는 버전을 확인하세요.");
  const doc = parsed.data;
  if (doc.format === 1) migrateSymbols(doc);
  if (doc.format < 3) {
    for (const c of doc.cells) {
      const s = c.settings;
      if (
        c.kind === "math" &&
        [
          c.source,
          s.assume,
          s.constraints,
          s.bindings,
          s.original,
          ...Object.values(s.table).map((d) => d.value),
        ].some((t) =>
          /(?:tan|a(?:rc)?(?:sin|cos|tan)|sinh|cosh|tanh)\s*(?:\\left\s*)?\(/.test(
            t,
          ),
        )
      )
        c.reviewCalls = true;
    }
    doc.format = 3;
  }
  const ids = new Set<string>();
  const resultIds = new Set<string>();
  for (const c of doc.cells) {
    if (ids.has(c.id)) throw Error("셀 ID가 중복됩니다.");
    if (
      c.ref &&
      (!ids.has(c.ref.cell) ||
        !doc.cells.some((s) => s.id === c.ref?.cell && s.kind === "math"))
    )
      throw Error("순환 또는 잘못된 셀 연결입니다.");
    for (const use of c.uses ?? []) {
      if (
        !ids.has(use.cell) &&
        ((c.snapshot && !c.snapshot.stale) ||
          doc.cells.some((p) => p.id === use.cell))
      )
        throw Error("함수 출처를 확인하세요.");
    }
    if (
      c.snapshot &&
      !c.snapshot.stale &&
      JSON.stringify(dependencies(c, doc)) !== JSON.stringify(c.uses ?? [])
    )
      throw Error("함수 연결을 확인하세요.");
    ids.add(c.id);
    if (c.snapshot) {
      if (resultIds.has(c.snapshot.id)) throw Error("결과 ID가 중복됩니다.");
      resultIds.add(c.snapshot.id);
    }
    const branches = new Set<string>();
    for (const r of c.snapshot ? branchesOf(c.snapshot.result) : []) {
      if (
        branches.has(r.id) ||
        new Set(r.values.map((v) => v.id)).size !== r.values.length
      )
        throw Error("분기 또는 값 ID가 중복됩니다.");
      branches.add(r.id);
      const declared = c.uses?.length
        ? new Set(c.uses.map((u) => u.name))
        : undefined;
      for (const v of [...r.values, ...(r.details ?? [])])
        parse(v.source, "source", undefined, declared);
      for (const cond of r.conditions) validateCondition(cond, declared);
      if (
        [
          "undefined",
          "inapplicable",
          "infeasible",
          "unbounded",
          "limit",
          "unresolved",
        ].includes(r.status) &&
        r.values.length
      )
        throw Error("결과 상태와 값이 일치하지 않습니다.");
    }
    const cellDeclared = c.uses?.length
      ? new Set(c.uses.map((u) => u.name))
      : undefined;
    for (const cond of c.inherited) validateCondition(cond, cellDeclared);
    for (const v of c.related ?? [])
      parse(v.source, "source", undefined, cellDeclared);
    if (
      c.ref &&
      !linked(doc, c) &&
      !c.missing &&
      !doc.cells.find((p) => p.id === c.ref?.cell)?.snapshot?.stale
    )
      throw Error("출처의 선택값과 조건을 확인하세요.");
  }
  return doc;
}
export function linked(doc: Doc, c: Cell) {
  if (c.missing) return false;
  const ref = c.ref;
  if (!ref) return true;
  const parent = doc.cells.find((x) => x.id === ref.cell)?.snapshot;
  if (!parent || parent.stale || parent.id !== ref.result) return false;
  const row = branchesOf(parent.result).find((r) => r.id === ref.branch);
  return (
    !!row &&
    row.values.some((v) => v.id === ref.value && v.source === c.source) &&
    sameConditions(row.conditions, c.inherited) &&
    sameDetails(row, c)
  );
}
function sameDetails(row: Row, c: Cell) {
  if (
    row.region &&
    !Object.entries(row.region).every(([k, v]) => c.settings.options[k] === v)
  )
    return false;
  if (JSON.stringify(row.sample) !== JSON.stringify(c.sample)) return false;
  const a = row.details ?? [],
    b = c.related ?? [];
  return (
    a.length === b.length &&
    a.every((v, i) => v.source === b[i].source && v.label === b[i].label)
  );
}
function sameConditions(a: Cell["inherited"], b: Cell["inherited"]) {
  return (
    a.length === b.length &&
    a.every((v, i) => v.origin === b[i].origin && v.source === b[i].source)
  );
}
export function changed(doc: Doc, id: string, patch: Partial<Cell>) {
  const invalid = new Set([id]);
  const draft = {
    ...doc,
    cells: doc.cells.map((c) => (id === c.id ? { ...c, ...patch } : c)),
  };
  const cells = draft.cells.map((c) => {
    const uses = dependencies(c, draft);
    if (
      (c.ref && invalid.has(c.ref.cell)) ||
      uses.some((u) => invalid.has(u.cell)) ||
      JSON.stringify(uses) !== JSON.stringify(c.uses ?? [])
    )
      invalid.add(c.id);
    if (!invalid.has(c.id)) return c;
    return {
      ...c,
      uses: uses.length ? uses : undefined,
      rev: c.rev + 1,
      snapshot: c.snapshot && { ...c.snapshot, stale: true },
    };
  });
  return { ...doc, cells };
}
export function completed(
  doc: Doc,
  id: string,
  result: Result,
  resultId: string,
) {
  const previous = doc.cells.find((p) => p.id === id);
  const next = changed(doc, id, {});
  return {
    ...doc,
    cells: next.cells.map((c) => {
      if (c.id === id)
        return {
          ...c,
          rev: c.rev - 1,
          snapshot: { id: resultId, version: engine, result, stale: false },
        };
      if (c.ref?.cell !== id) return c;
      const prior = previous?.snapshot?.result;
      const old =
        prior && branchesOf(prior).find((r) => r.id === c.ref?.branch);
      const value = old?.values.find((v) => v.id === c.ref?.value);
      const updated = branchesOf(result).find((r) => r.id === c.ref?.branch);
      const replacement = updated?.values.find(
        (v) => v.id === value?.id && v.label === value?.label,
      );
      // A formula or selected data column has a stable role. Solver branches do not.
      const single =
        prior?.rows.length === 1 &&
        result.rows.length === 1 &&
        prior.kind === result.kind &&
        old?.status === "expression" &&
        updated?.status === "expression" &&
        old.label === updated.label &&
        sameConditions(old.conditions, updated.conditions) &&
        sameDetails(updated, c) &&
        old.values.length === 1 &&
        updated.values.length === 1 &&
        old.id !== "difference" &&
        !old.region &&
        !updated.region;
      const column =
        old?.sample &&
        updated?.sample &&
        JSON.stringify(old.sample.columns) ===
          JSON.stringify(updated.sample.columns);
      if (
        !c.missing &&
        previous &&
        updated &&
        replacement &&
        (single || column)
      ) {
        return {
          ...c,
          source: replacement.source,
          inherited: updated.conditions,
          related: updated.details,
          sample: updated.sample,
          approx:
            previous.approx ||
            !!updated.truncated ||
            (!!updated.sample && c.settings.op !== "exact"),
          settings: {
            ...c.settings,
            original:
              c.settings.op === "plot" && previous.settings.op === "simplify"
                ? previous.source
                : c.settings.original,
          },
          ref: { ...c.ref, result: resultId },
        };
      }
      if (c.missing) return c;
      const candidates = branchesOf(result)
        .filter(
          (r) => (r.id === "difference") === (c.ref?.branch === "difference"),
        )
        .flatMap((row) =>
          sameConditions(row.conditions, c.inherited) && sameDetails(row, c)
            ? row.values
                .filter(
                  (v) =>
                    v.source === c.source &&
                    v.label === value?.label &&
                    row.status === old?.status &&
                    !!row.truncated === !!old?.truncated,
                )
                .map((v) => ({ branch: row.id, value: v.id }))
            : [],
        );
      if (candidates.length !== 1) return { ...c, missing: true };
      return {
        ...c,
        missing: false,
        ref: { ...c.ref, ...candidates[0], result: resultId },
      };
    }),
  };
}
export function follow(
  parent: Cell,
  row: Row,
  value: Value,
  op: Op,
  approx = false,
) {
  const c = cell(value.source, {
    system: parent.settings.system,
    options: row.region ?? {},
    op,
    original:
      op === "plot" && parent.settings.op === "simplify" ? parent.source : "",
  });
  if (parent.uses?.length) c.uses = parent.uses;
  const declared = c.uses?.length
    ? new Set(c.uses.map((u) => u.name))
    : undefined;
  c.settings.table = Object.fromEntries(
    Object.entries(parent.settings.table)
      .filter(([k]) =>
        names([parse(c.source, "source", undefined, declared)]).includes(k),
      )
      .map(([k, d]) => [k, { ...d, value: "" }]),
  );
  if (row.id === "difference") {
    c.settings.vars = parent.settings.vars;
    c.settings.xmax = "3";
  }
  c.inherited = row.conditions;
  c.related = row.details;
  c.sample = row.sample;
  c.approx =
    parent.approx ||
    approx ||
    !!row.truncated ||
    (!!row.sample && op !== "exact");
  if (!approx && parent.snapshot)
    c.ref = {
      cell: parent.id,
      result: parent.snapshot.id,
      branch: row.id,
      value: value.id,
    };
  if (parent.uses?.length) c.uses = parent.uses;
  return c;
}
function imaginary(e: Expr): Expr {
  if (e.op === "sym" && e.value === "i") return { ...e, op: "const" };
  return { ...e, args: e.args.map(imaginary) };
}
function splitList(
  s: string,
  field: string,
  complex = false,
  context?: ReturnType<typeof dynamics>,
  scope?: ReturnType<typeof functionScope>,
) {
  const list: Expr[] = [];
  if (!s.trim()) return list;
  let offset = 0,
    brackets = 0;
  for (let i = 0; i <= s.length; i++) {
    if ("[({".includes(s[i])) brackets++;
    if ("])}".includes(s[i])) brackets--;
    if (
      i === s.length ||
      (!brackets && s[i - 1] !== "\\" && ",;\n".includes(s[i]))
    ) {
      try {
        const raw = parse(s.slice(offset, i), field, context, scope?.known);
        const expr = scope ? scope.resolve(raw) : raw;
        list.push(...items(complex ? imaginary(expr) : expr));
      } catch (e) {
        if (e instanceof Diagnostic)
          throw new Diagnostic(
            e.message,
            e.start + offset,
            e.end + offset,
            field,
          );
        throw e;
      }
      offset = i + 1;
    }
  }
  return list;
}
export function expressions(c: Cell, doc?: Doc) {
  if (c.settings.op === "data" || c.settings.op === "define") return [];
  const es = splitList(
    c.source,
    "source",
    c.settings.system === "complex",
    dynamics(c.settings.op, c.settings.options),
    functionScope(c, doc),
  );
  if (!es.length) throw new Diagnostic("수식을 입력하세요.");
  return es;
}
export function symbols(c: Cell, es: Expr[], declared?: ReadonlySet<string>) {
  return names([
    ...es,
    ...constraints(c.settings),
    ...c.inherited.map((v) => parse(v.source, "inherited", undefined, declared)),
    ...(c.related ?? []).map((v) =>
      parse(v.source, "source", undefined, declared),
    ),
  ]);
}
export function optimizing(op: Op) {
  return op === "minimize" || op === "maximize" || op === "kkt";
}
function constraints(s: Settings) {
  return optimizing(s.op) || s.op === "contour"
    ? splitList(s.constraints, "constraints")
    : [];
}
export function graphNumber(s: string) {
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d{1,3}|\/\d+)?$/i.test(s.trim()))
    return NaN;
  const [a, b = "1"] = s.split("/");
  const numeric = Number(a) / Number(b);
  if (
    !Number.isFinite(Number(b)) ||
    (numeric === 0 && /[1-9]/.test(a.split(/e/i)[0]))
  )
    return NaN;
  return numeric;
}
export function observationRows(data: string) {
  if (!data.trim()) return [];
  return data
    .replace(/\r\n?/g, "\n")
    .replace(/\n+$/, "")
    .split("\n")
    .map((line) =>
      /[,\t]/.test(line)
        ? line.split(/[,\t]/).map((part) => part.trim())
        : line.trim().split(/\s+/),
    );
}
function plotSettings(s: Settings, params: string[]) {
  const x = [s.xmin.trim(), s.xmax.trim()];
  const y = s.ymin || s.ymax ? [s.ymin, s.ymax].map(graphNumber) : [];
  const valid = (p: number[]) =>
    p.every(Number.isFinite) && p[0] < p[1] && Number.isFinite(p[1] - p[0]);
  if (!valid(x.map(graphNumber)) || (y.length && !valid(y)))
    throw new Diagnostic(
      "축 범위에 유한한 최솟값과 더 큰 최댓값을 넣으세요.",
      0,
      1,
      "range",
    );
  // Keep the spelling of coordinates and parameters for exact domain checks in the worker.
  const points = observationRows(s.data).map((fields, i) => {
    const nums = fields.map(graphNumber);
    for (let j = 0; j < 2; j++)
      if (!Number.isFinite(nums[j]))
        throw new Diagnostic(
          i + 1 + "행 " + (j + 1) + "열을 숫자로 고치세요.",
          0,
          1,
          "data",
        );
    if (nums.length !== 2)
      throw new Diagnostic(i + 1 + "행은 두 열만 입력하세요.", 0, 1, "data");
    return fields;
  });
  const values = Object.fromEntries(
    params.map((k) => {
      const v = s.sliders[k]?.current.trim() ?? "";
      if (!Number.isFinite(graphNumber(v)))
        throw new Diagnostic(display(k) + " 값을 입력하세요.", 0, 1, "slider");
      return [k, v];
    }),
  );
  return {
    x,
    y,
    values,
    points,
    original: s.original ? parse(s.original) : null,
  };
}
export function prepare(c: Cell, doc?: Doc) {
  if (c.reviewCalls)
    throw new Diagnostic(
      "이전 문서의 함수 표기를 확인하세요. 곱셈이라면 *를 넣으세요.",
    );
  const es = expressions(c, doc);
  const scope = functionScope(c, doc);
  const s = c.settings;
  const all = symbols(c, es, scope?.known);
  const vars = s.vars.length
    ? s.vars
    : all.length === 1 ||
        (["contour", "surface"].includes(s.op) && all.length === 2)
      ? all
      : [];
  if (new Set(vars).size !== vars.length)
    throw new Diagnostic("변수를 중복 선택할 수 없습니다.", 0, 1, "vars");
  const required = [
    "diff",
    "implicit",
    "contour",
    "surface",
    "sweep",
    "integrate",
    "definite",
    "taylor",
    "sum",
    "statics",
    "limit",
    "inequality",
    "reduce",
    "kkt",
    "root",
    "solve",
    "plot",
    "gradient",
    "differential",
    "jacobian",
    "hessian",
    "minimize",
    "maximize",
  ].includes(s.op);
  const bad = (msg: string, field = "vars"): never => {
    throw new Diagnostic(msg, 0, 1, field);
  };
  if (s.system === "complex") {
    if (
      ![
        "complex",
        "eigen",
        "exact",
        "simplify",
        "factor",
        "expand",
        "substitute",
        "solve",
      ].includes(s.op)
    )
      bad("이 연산은 실수 범위에서 지원합니다.", "system");
    if (s.assume.trim())
      bad(
        "복소수 모드에서는 가정을 비우세요. 대소 비교는 실수 전용입니다.",
        "assume",
      );
  } else if (s.op === "complex") bad("복소수 범위를 선택하세요.", "system");
  const context = dynamics(s.op, s.options);
  const boundary =
    context && s.op !== "phase"
      ? splitList(
          s.options.boundary ??
            (s.op === "ivp" ? "y(0)=1" : s.op === "laplace" ? "y(0)=3" : ""),
          "boundary",
          false,
          context,
          functionScope(c, doc),
        )
      : [];
  if (context) {
    if (es.length !== context.states.length || !es.every((e) => e.op === "="))
      bad("함수마다 도함수가 있는 등식을 입력하세요.", "source");
    if (!boundary.every((e) => e.op === "="))
      bad("조건은 y(0)=1처럼 입력하세요.", "boundary");
  } else if (s.op === "root") {
    if (es.some((e) => isCondition(e) && e.op !== "="))
      bad("식 또는 등식을 입력하세요.", "source");
    if (es.length !== vars.length)
      bad("식의 개수와 같은 수의 변수를 선택하세요.");
  } else if (s.op === "surface") {
    if (vars.length !== 2 || es.length !== 1 || es.some(isCondition))
      bad("높이 함수와 두 축 변수를 지정하세요.", "source");
  } else if (s.op === "contour") {
    if (vars.length !== 2) bad("두 축 변수를 차례로 선택하세요.");
    if (es.filter((e) => !isCondition(e)).length > 1)
      bad("높이 함수 하나와 경계 조건을 입력하세요.", "source");
  } else if (s.op === "inequality" || s.op === "reduce") {
    if (!es.every(isCondition)) bad("부등식이나 등식을 입력하세요.", "source");
  } else if (s.op === "verify") {
    if (es.length !== 1 || es[0].op !== "=")
      bad("비교할 두 식을 좌변 = 우변 형식으로 입력하세요.", "source");
  } else if (s.op === "implicit") {
    if (es.length !== 1 || (isCondition(es[0]) && es[0].op !== "="))
      bad("등식 F(x,y)=0 또는 식 F(x,y) 하나를 입력하세요.", "source");
    if (vars.length !== 2)
      bad("독립변수와 종속변수 두 개를 순서대로 선택하세요.");
  } else if (s.op === "solve") {
    if (!es.every((e) => e.op === "="))
      bad("방정식마다 등호를 넣으세요.", "source");
  } else if (
    s.op !== "data" &&
    s.op !== "define" &&
    (es.some(isCondition) || es.length !== 1)
  )
    bad("식 하나를 입력하거나 방정식 풀기를 선택하세요.", "source");
  if (required && (!vars.length || vars.some((v) => !all.includes(v))))
    bad(s.op === "solve" ? "풀 변수를 선택하세요." : "변수를 선택하세요.");
  if (
    [
      "diff",
      "plot",
      "sweep",
      "integrate",
      "definite",
      "taylor",
      "sum",
      "statics",
      "limit",
    ].includes(s.op) &&
    vars.length !== 1
  )
    bad("변수 한 개를 선택하세요.");
  const tests = constraints(s);
  if (!tests.every(isCondition))
    bad("제약을 등식 또는 부등식으로 입력하세요.", "constraints");
  const assume = splitList(s.assume, "assume");
  const inherited = c.inherited.map((v) => ({
    origin: v.origin,
    expr: parse(v.source, "inherited", undefined, scope?.known),
  }));
  if (![...assume, ...inherited.map((x) => x.expr)].every(isCondition))
    bad("가정에는 등식 또는 부등식을 입력하세요.", "assume");
  if (
    conflict([
      ...assume,
      ...inherited.filter((x) => x.origin === "assumption").map((x) => x.expr),
    ])
  )
    bad("가정이 충돌합니다. 범위를 확인하세요.", "assume");
  const bindings =
    s.op === "substitute"
      ? splitList(
          s.bindings,
          "bindings",
          s.system === "complex",
          undefined,
          functionScope(c, doc),
        )
      : [];
  if (
    s.op === "substitute" &&
    (!bindings.length ||
      bindings.some(
        (e) =>
          e.op !== "=" ||
          e.args[0].op !== "sym" ||
          !all.includes(e.args[0].value),
      ) ||
      new Set(bindings.map((e) => e.args[0].value)).size !== bindings.length)
  )
    bad("식에 있는 기호마다 값을 한 번씩 지정하세요. 예) x=3, y=1", "bindings");
  if (
    s.op === "numeric" &&
    (!Number.isInteger(s.digits) || s.digits < 1 || s.digits > 1000)
  )
    bad("유효 자릿수는 1부터 1000까지입니다.", "digits");
  if (
    s.op === "diff" &&
    (!Number.isInteger(s.order) || s.order < 1 || s.order > 50)
  )
    bad("미분 차수는 1부터 50까지입니다.", "order");
  return {
    es,
    localResult:
      s.op === "define"
        ? functionScope(c, doc).definition()
        : s.op === "data"
          ? dataResult(c.source, s.options.columns)
          : undefined,
    sample: c.sample,
    tests,
    related:
      s.op === "substitute" || s.op === "statics"
        ? (c.related ?? []).map((v) => ({
            label: v.label,
            expr: parse(v.source, "source", undefined, scope?.known),
          }))
        : [],
    declarations: shapes(
      es,
      Object.fromEntries(
        Object.entries(s.table).filter(([k]) => all.includes(k)),
      ),
    ),
    boundary,
    context,
    system: s.system,
    op: s.op,
    options: optionValues(
      s.op,
      s.options,
      s.op === "contour" ? functionScope(c, doc) : undefined,
    ),
    vars,
    assume,
    inherited,
    bindings,
    digits: s.digits,
    order: s.order,
    approx: c.approx,
    plot:
      s.op === "plot"
        ? plotSettings(
            s,
            all.filter((x) => !vars.includes(x)),
          )
        : optimizing(s.op) && vars.length === 1
          ? plotSettings({ ...s, original: "", data: "" }, [])
          : null,
  };
}
export type RequestData = ReturnType<typeof prepare>;
