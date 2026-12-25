// Run with: UPDATE_MANUAL=1 pnpm exec vitest run site/verify.test.ts
// Verifies every example in site/catalog.ts through real prepare() + real engine.main.dispatch().
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  cell,
  commands,
  completed,
  documentFile,
  follow,
  prepare,
  resultSchema,
  type Cell,
  type Op,
  type Result,
} from "../src/model";
import { optionSummary } from "../src/options";
import { Diagnostic, expressionsToTex } from "./tex-helper";
import {
  BASIC_CASES,
  COMMAND_REFS,
  ECONOMICS_CASES,
  ENGINEERING_CASES,
  MATH_CASES,
  type CaseSpec,
  type StepSpec,
} from "./catalog";

type VerifiedStep = {
  label?: string;
  op: Op;
  opLabel: string;
  source: string;
  inputTex: string;
  meta: string[];
  note?: string;
  kind: "result" | "error";
  errorMessage?: string;
  result?: {
    kind: Result["kind"];
    title: string;
    rows: Array<{
      label: string;
      status: string;
      answer: string;
      conditions: Array<{ origin: string; latex: string; source: string }>;
      details?: Array<{ label: string; latex: string }>;
      approximate?: { decimal: string; digits: number; guaranteed: boolean };
      truncated?: boolean;
      valuesCount: number;
    }>;
    proof: string[];
    report?: { headers: string[]; rows: string[][] };
    hasGraph?: boolean;
    hasPlane?: boolean;
    hasField?: boolean;
    hasChart?: boolean;
    hasHeat?: boolean;
    holes?: [number, number][];
    breaks?: number[];
    graphPoints?: [number, number, number | null][];
  };
};

type BatchItem = { key: string; payload: string };
type BatchResponse = {
  key: string;
  state: string;
  result?: unknown;
  message?: string;
};

function runEngineBatch(items: BatchItem[]): Map<string, BatchResponse> {
  if (items.length === 0) return new Map();
  const py = [
    "import json, sys",
    "from engine.main import dispatch",
    "items = json.load(sys.stdin)",
    "out = []",
    "for item in items:",
    "    raw = dispatch(item['payload'])",
    "    res = json.loads(raw)",
    "    res['key'] = item['key']",
    "    out.append(res)",
    "print(json.dumps(out, ensure_ascii=False))",
  ].join("\n");
  const stdout = execFileSync("uv", ["run", "python", "-c", py], {
    input: JSON.stringify(items),
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024,
  });
  const parsed = JSON.parse(stdout) as BatchResponse[];
  return new Map(parsed.map((r) => [r.key, r]));
}

function buildMeta(s: StepSpec): string[] {
  const opts = s.settings ?? {};
  const list: string[] = [];
  if (opts.system === "complex") list.push("복소수 범위");
  if (opts.vars?.length) list.push("변수 " + opts.vars.join(", "));
  if (opts.assume?.trim()) list.push("가정 " + opts.assume.trim());
  if (opts.constraints?.trim()) list.push("제약 " + opts.constraints.trim());
  if (opts.bindings?.trim()) list.push("대입 " + opts.bindings.trim());
  if (s.op === "numeric" && opts.digits) list.push(`유효 ${opts.digits}자리`);
  if (s.op === "diff" && opts.order && opts.order !== 1)
    list.push(`${opts.order}차`);
  if (opts.table && Object.keys(opts.table).length) {
    const decls = Object.entries(opts.table).map(([k, d]) => {
      const shape = d.kind === "scalar" ? "스칼라" : `${d.rows}×${d.cols}`;
      const flags = [
        d.symmetric ? "대칭" : "",
        d.pd ? "PD" : "",
        d.psd ? "PSD" : "",
        d.invertible ? "가역" : "",
        d.fullColRank ? "full rank" : "",
      ]
        .filter(Boolean)
        .join("·");
      const val = d.value ? `=${d.value}` : "";
      return `${k}:${shape}${flags ? `(${flags})` : ""}${val}`;
    });
    list.push("기호 " + decls.join(", "));
  }
  if (opts.options && Object.keys(opts.options).length) {
    const summary = optionSummary(s.op, opts.options);
    if (summary) list.push(summary);
  }
  if (s.op === "plot") {
    if (opts.xmin || opts.xmax)
      list.push(`x∈[${opts.xmin ?? "-3"}, ${opts.xmax ?? "4"}]`);
    if (opts.data?.trim())
      list.push(`자료점 ${opts.data.trim().split("\n").length}개`);
  }
  return list;
}

function summarizeResult(res: Result): NonNullable<VerifiedStep["result"]> {
  return {
    kind: res.kind,
    title: res.title,
    rows: res.rows.map((r) => ({
      label: r.label,
      status: r.status,
      answer: r.answer,
      conditions: r.conditions,
      ...(r.details?.length
        ? {
            details: r.details.map((d) => ({
              label: d.label,
              latex: d.latex,
            })),
          }
        : {}),
      ...(r.approximate ? { approximate: r.approximate } : {}),
      ...(r.truncated ? { truncated: r.truncated } : {}),
      valuesCount: r.values.length,
    })),
    proof: res.proof,
    ...(res.report
      ? {
          report: {
            headers: res.report.headers,
            // Trim very long numerical tables for compact manual display
            rows: res.report.rows.slice(0, 12),
          },
        }
      : {}),
    ...(res.graph
      ? {
          hasGraph: true,
          holes: res.graph.holes,
          breaks: res.graph.breaks,
          graphPoints: res.graph.points,
        }
      : {}),
    ...(res.plane ? { hasPlane: true } : {}),
    ...(res.field ? { hasField: true } : {}),
    ...(res.chart || res.charts?.length ? { hasChart: true } : {}),
    ...(res.heat ? { hasHeat: true } : {}),
  };
}

function executeChain(
  idPrefix: string,
  steps: StepSpec[],
): { verified: VerifiedStep[]; docSteps: Cell[] } {
  let doc = documentFile([], idPrefix);
  const builtCells: Cell[] = [];
  const verified: VerifiedStep[] = [];

  for (let idx = 0; idx < steps.length; idx++) {
    const spec = steps[idx];
    const cid = `${idPrefix}-${idx + 1}`;
    let c: Cell;
    if (spec.follow) {
      const parent = builtCells[spec.follow.step];
      const row =
        parent?.snapshot?.result.rows[spec.follow.row ?? 0] ?? undefined;
      const val = row?.values[spec.follow.value ?? 0] ?? undefined;
      if (!parent || !row || !val) {
        throw new Error(
          `${cid}: follow target step ${spec.follow.step} row ${spec.follow.row ?? 0} value ${spec.follow.value ?? 0} missing`,
        );
      }
      c = follow(parent, row, val, spec.op, spec.follow.approx ?? false);
      if (spec.settings) Object.assign(c.settings, spec.settings);
      c.id = cid;
    } else {
      c = cell(spec.source, { ...spec.settings, op: spec.op });
      c.id = cid;
    }
    if (spec.usesDefine !== undefined) {
      const defCell = builtCells[spec.usesDefine];
      if (!defCell) throw new Error(`${cid}: define step missing`);
      const nameMatch = defCell.source.match(/^\s*([a-zA-Z]+)/);
      if (nameMatch) c.uses = [{ name: nameMatch[1], cell: defCell.id }];
    }
    doc.cells.push(c);

    let inputTex = "";
    try {
      inputTex = expressionsToTex(c, doc);
    } catch {
      inputTex = "";
    }

    if (spec.expectError) {
      let caught = "";
      try {
        prepare(c, doc);
      } catch (err) {
        caught =
          err instanceof Diagnostic || err instanceof Error
            ? err.message
            : String(err);
      }
      expect(caught, `${cid} should produce diagnostic error`).toBeTruthy();
      builtCells.push(c);
      verified.push({
        label: spec.label,
        op: spec.op,
        opLabel: commands[spec.op],
        source: c.source,
        inputTex,
        meta: buildMeta(spec),
        note: spec.note,
        kind: "error",
        errorMessage: caught,
      });
      continue;
    }

    const req = prepare(c, doc);
    let result: Result;
    if (req.localResult) {
      result = resultSchema.parse(req.localResult);
    } else {
      const map = runEngineBatch([
        { key: cid, payload: JSON.stringify(req) },
      ]);
      const resp = map.get(cid)!;
      expect(resp.state, `${cid}: ${resp.message ?? ""}`).toBe("done");
      result = resultSchema.parse(resp.result);
    }
    doc = completed(doc, cid, result, `res-${cid}`);
    const doneCell = doc.cells.find((x) => x.id === cid)!;
    builtCells.push(doneCell);
    verified.push({
      label: spec.label,
      op: spec.op,
      opLabel: commands[spec.op],
      source: c.source,
      inputTex,
      meta: buildMeta(spec),
      note: spec.note,
      kind: "result",
      result: summarizeResult(result),
    });
  }
  return { verified, docSteps: builtCells };
}

// Fast batched verifier for standalone (non-chained) examples
function executeAll(): {
  cases: Record<string, VerifiedStep[]>;
  commands: Record<string, { verified: VerifiedStep; setup?: VerifiedStep }>;
} {
  const allCases: CaseSpec[] = [
    ...BASIC_CASES,
    ...MATH_CASES,
    ...ENGINEERING_CASES,
    ...ECONOMICS_CASES,
  ];
  const pending: BatchItem[] = [];
  const docMap = new Map<string, ReturnType<typeof documentFile>>();

  // 1) Collect all non-chained first steps + all standalone command refs
  type Task = {
    key: string;
    spec: StepSpec;
    cell: Cell;
    doc: ReturnType<typeof documentFile>;
    inputTex: string;
    localResult?: Result;
    errorMessage?: string;
  };
  const caseTasks = new Map<string, Task[]>();
  const refTasks = new Map<Op, Task>();

  // Prepare standalone refs first
  for (const ref of COMMAND_REFS) {
    const doc = documentFile([], `ref-${ref.op}`);
    const c = cell(ref.example.source, {
      ...ref.example.settings,
      op: ref.example.op,
    });
    c.id = `ref-${ref.op}`;
    doc.cells.push(c);
    let inputTex = "";
    try {
      inputTex = expressionsToTex(c, doc);
    } catch {
      inputTex = "";
    }
    const req = prepare(c, doc);
    const task: Task = {
      key: c.id,
      spec: ref.example,
      cell: c,
      doc,
      inputTex,
    };
    if (req.localResult) {
      task.localResult = resultSchema.parse(req.localResult);
    } else {
      pending.push({ key: c.id, payload: JSON.stringify(req) });
    }
    refTasks.set(ref.op, task);
  }

  // Prepare case step 0 (and independent steps without follow/usesDefine)
  for (const cs of allCases) {
    const doc = documentFile([], cs.id);
    docMap.set(cs.id, doc);
    const tasks: Task[] = [];
    for (let i = 0; i < cs.steps.length; i++) {
      const spec = cs.steps[i];
      if (spec.follow || spec.usesDefine !== undefined) {
        tasks.push({
          key: `${cs.id}-${i + 1}`,
          spec,
          cell: cell(),
          doc,
          inputTex: "",
        });
        continue;
      }
      const c = cell(spec.source, { ...spec.settings, op: spec.op });
      c.id = `${cs.id}-${i + 1}`;
      doc.cells.push(c);
      let inputTex = "";
      try {
        inputTex = expressionsToTex(c, doc);
      } catch {
        inputTex = "";
      }
      if (spec.expectError) {
        let caught = "";
        try {
          prepare(c, doc);
        } catch (err) {
          caught =
            err instanceof Diagnostic || err instanceof Error
              ? err.message
              : String(err);
        }
        expect(caught, `${c.id} expected error`).toBeTruthy();
        tasks.push({
          key: c.id,
          spec,
          cell: c,
          doc,
          inputTex,
          errorMessage: caught,
        });
        continue;
      }
      const req = prepare(c, doc);
      const task: Task = { key: c.id, spec, cell: c, doc, inputTex };
      if (req.localResult) {
        task.localResult = resultSchema.parse(req.localResult);
      } else {
        pending.push({ key: c.id, payload: JSON.stringify(req) });
      }
      tasks.push(task);
    }
    caseTasks.set(cs.id, tasks);
  }

  // Single Python batch execution for all independent steps!
  const responses = runEngineBatch(pending);

  const casesOut: Record<string, VerifiedStep[]> = {};
  const chainedPending: BatchItem[] = [];
  type ChainedSlot = {
    caseId: string;
    stepIdx: number;
    spec: StepSpec;
    c: Cell;
    inputTex: string;
    key: string;
  };
  const chainedSlots: ChainedSlot[] = [];

  for (const cs of allCases) {
    const tasks = caseTasks.get(cs.id)!;
    let doc = documentFile([], cs.id);
    const doneCells: (Cell | undefined)[] = [];
    const verified: VerifiedStep[] = [];

    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      const spec = t.spec;
      if (spec.follow || spec.usesDefine !== undefined) {
        const cid = `${cs.id}-${i + 1}`;
        let c: Cell;
        if (spec.follow) {
          const parent = doneCells[spec.follow.step];
          const row = parent?.snapshot?.result.rows[spec.follow.row ?? 0];
          const val = row?.values[spec.follow.value ?? 0];
          if (!parent || !row || !val) {
            throw new Error(`${cid}: missing follow source`);
          }
          c = follow(parent, row, val, spec.op, spec.follow.approx ?? false);
          if (spec.settings) Object.assign(c.settings, spec.settings);
          c.id = cid;
        } else {
          c = cell(spec.source, { ...spec.settings, op: spec.op });
          c.id = cid;
        }
        if (spec.usesDefine !== undefined) {
          const defCell = doneCells[spec.usesDefine];
          if (!defCell) throw new Error(`${cid}: missing define cell`);
          const m = defCell.source.match(/^\s*([a-zA-Z]+)/);
          if (m) c.uses = [{ name: m[1], cell: defCell.id }];
        }
        doc.cells.push(c);
        let inputTex = "";
        try {
          inputTex = expressionsToTex(c, doc);
        } catch {
          inputTex = "";
        }
        const req = prepare(c, doc);
        chainedPending.push({ key: cid, payload: JSON.stringify(req) });
        chainedSlots.push({
          caseId: cs.id,
          stepIdx: i,
          spec,
          c,
          inputTex,
          key: cid,
        });
        doneCells.push(c);
        verified.push({
          label: spec.label,
          op: spec.op,
          opLabel: commands[spec.op],
          source: c.source,
          inputTex,
          meta: buildMeta(spec),
          note: spec.note,
          kind: "result",
        });
        continue;
      }

      if (spec.expectError) {
        doneCells.push(t.cell);
        verified.push({
          label: spec.label,
          op: spec.op,
          opLabel: commands[spec.op],
          source: t.cell.source,
          inputTex: t.inputTex,
          meta: buildMeta(spec),
          note: spec.note,
          kind: "error",
          errorMessage: t.errorMessage,
        });
        continue;
      }

      let result: Result;
      if (t.localResult) {
        result = t.localResult;
      } else {
        const resp = responses.get(t.key)!;
        expect(resp.state, `${t.key}: ${resp.message ?? ""}`).toBe("done");
        result = resultSchema.parse(resp.result);
      }
      doc.cells.push(t.cell);
      doc = completed(doc, t.cell.id, result, `res-${t.cell.id}`);
      const finished = doc.cells.find((x) => x.id === t.cell.id)!;
      doneCells.push(finished);
      verified.push({
        label: spec.label,
        op: spec.op,
        opLabel: commands[spec.op],
        source: t.cell.source,
        inputTex: t.inputTex,
        meta: buildMeta(spec),
        note: spec.note,
        kind: "result",
        result: summarizeResult(result),
      });
    }
    casesOut[cs.id] = verified;
  }

  // Second batch for chained follow / usesDefine steps!
  const chainedRes = runEngineBatch(chainedPending);
  for (const slot of chainedSlots) {
    const resp = chainedRes.get(slot.key)!;
    expect(resp.state, `${slot.key}: ${resp.message ?? ""}`).toBe("done");
    const result = resultSchema.parse(resp.result);
    casesOut[slot.caseId][slot.stepIdx].result = summarizeResult(result);
  }

  const commandsOut: Record<string, { verified: VerifiedStep }> = {};
  for (const ref of COMMAND_REFS) {
    const t = refTasks.get(ref.op)!;
    let result: Result;
    if (t.localResult) {
      result = t.localResult;
    } else {
      const resp = responses.get(t.key)!;
      expect(resp.state, `${t.key}: ${resp.message ?? ""}`).toBe("done");
      result = resultSchema.parse(resp.result);
    }
    commandsOut[ref.op] = {
      verified: {
        op: ref.op,
        opLabel: commands[ref.op],
        source: t.cell.source,
        inputTex: t.inputTex,
        meta: buildMeta(ref.example),
        kind: "result",
        result: summarizeResult(result),
      },
    };
  }

  return { cases: casesOut, commands: commandsOut };
}

describe("GitHub Pages 설명서 카탈로그 검증", () => {
  it("src/model.ts의 모든 명령어(57개)를 빠짐없이 포함한다", () => {
    const modelOps = Object.keys(commands).sort();
    const refOps = COMMAND_REFS.map((r) => r.op).sort();
    expect(refOps).toEqual(modelOps);
    expect(new Set(COMMAND_REFS.map((r) => r.op)).size).toBe(modelOps.length);
  });

  const update = it.runIf(process.env.UPDATE_MANUAL === "1");
  update(
    "모든 기초·고급·레퍼런스 사례를 실제 파서와 엔진으로 실행·검증해 site/verified.json을 갱신한다",
    () => {
      const verified = executeAll();
      writeFileSync(
        "site/verified.json",
        JSON.stringify(verified, null, 2) + "\n",
        "utf8",
      );
      expect(Object.keys(verified.commands).length).toBe(
        Object.keys(commands).length,
      );
      expect(Object.keys(verified.cases).length).toBe(
        BASIC_CASES.length +
          MATH_CASES.length +
          ENGINEERING_CASES.length +
          ECONOMICS_CASES.length,
      );
    },
    180000,
  );

  it("저장된 site/verified.json이 카탈로그의 모든 항목과 일치한다", () => {
    const raw = JSON.parse(readFileSync("site/verified.json", "utf8")) as {
      cases: Record<string, VerifiedStep[]>;
      commands: Record<string, { verified: VerifiedStep }>;
    };
    const allCases = [
      ...BASIC_CASES,
      ...MATH_CASES,
      ...ENGINEERING_CASES,
      ...ECONOMICS_CASES,
    ];
    for (const cs of allCases) {
      expect(raw.cases[cs.id], `missing case ${cs.id}`).toBeDefined();
      expect(raw.cases[cs.id].length).toBe(cs.steps.length);
    }
    for (const ref of COMMAND_REFS) {
      expect(raw.commands[ref.op], `missing command ${ref.op}`).toBeDefined();
      expect(raw.commands[ref.op].verified.result).toBeDefined();
    }
  });
});

// Unused helper export kept for future chaining extensions
export { executeChain };
