import { section, resetCamera } from "./mesh";
import { optionSummary } from "./options";
import { exportCode, type TargetLang } from "./codegen";
import { useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import {
  commands,
  expressions,
  observationRows,
  type Cell,
  type Doc,
  type Row,
} from "./model";
import { MathText, Modal } from "./shared";
import { display, names, tex } from "./parser";

export function download(
  name: string,
  text: string,
  type = "application/json",
) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
export function formula(r: Row) {
  const tests = r.conditions.map((c) => c.latex);
  return (
    r.answer + (tests.length ? " \\qquad (" + tests.join(",\\; ") + ")" : "")
  );
}
export function precision(r: Row) {
  const a = r.approximate;
  return a
    ? "유효 " +
        a.digits +
        "자리 요청 · " +
        (a.guaranteed ? a.digits + "자리 보장" : "정확도 미확인")
    : "";
}
function original(c: Cell) {
  try {
    return expressions(c)
      .map((e) => tex(e))
      .join(",\\quad ");
  } catch {
    return "";
  }
}
export function markdown(
  c: Cell,
  rows = c.snapshot?.result.rows ?? [],
  all = true,
) {
  if (c.kind === "text") return c.source;
  const f = original(c);
  const meta = [
    commands[c.settings.op],
    c.copiedFrom ? "원식 사본 " + c.copiedFrom : "",
    c.settings.system === "complex" ? "복소수 · i는 허수단위" : "",
    optionSummary(c.settings.op, c.settings.options),
    c.settings.vars.join(", "),
    c.settings.op === "substitute" ? c.settings.bindings : "",
    ["minimize", "maximize", "contour"].includes(c.settings.op)
      ? c.settings.constraints
      : "",
    c.settings.assume,
  ]
    .filter(Boolean)
    .join(" · ");
  const raw =
    c.settings.op === "data"
      ? "자료\n\n" + c.source.replace(/^(.*)$/gm, "    $1") + "\n\n"
      : "원문 " + c.source;
  const out = [(f ? "원식 $" + f + "$" : raw) + " · " + meta];
  if (c.sample)
    out.push(
      "열 " +
        c.sample.columns.join(", ") +
        " · 사용 행 " +
        c.sample.used.join(", ") +
        (c.sample.excluded.length
          ? " · 제외 행 " + c.sample.excluded.join(", ")
          : ""),
    );
  for (const [k, d] of Object.entries(c.settings.table)) {
    out.push(
      "$" +
        display(k).trim() +
        "$" +
        " · " +
        (d.kind === "scalar" ? "실수" : d.rows + " × " + d.cols) +
        (d.symmetric ? " · 대칭" : "") +
        (d.value ? " · " + d.value : ""),
    );
  }
  if (c.approx) out.push("근사 입력 · 정확도 미확인");
  if (c.snapshot?.stale) return out.concat("재계산 필요").join("\n\n");
  if (c.snapshot) out.push("**" + c.snapshot.result.title + "**");
  const plane = c.snapshot?.result.plane;
  if (plane && all) {
    const [a, b, d, e] = plane.range;
    const [x, y] = plane.axes.map((name) => name.replace(/[|\r\n]/g, " "));
    out.push(
      "평면 · " +
        x +
        " [" +
        a +
        ", " +
        b +
        "] · " +
        y +
        " [" +
        d +
        ", " +
        e +
        "]",
    );
    if (plane.points.length)
      out.push(
        "표시점 · " +
          plane.points.map((p) => "(" + p.join(", ") + ")").join(", "),
      );
    for (const curve of plane.curves) {
      out.push(
        curve.label +
          " · 진행 순서별 좌표 (근사)\n\n" +
          [
            "| 표본 | " + x + " | " + y + " |",
            "| ---: | ---: | ---: |",
            ...curve.points.map(
              ([u, v], i) => "| " + i + " | " + u + " | " + v + " |",
            ),
          ].join("\n"),
      );
    }
  }
  const g = c.snapshot?.result.graph;
  if (g) {
    const axis =
      c.settings.vars[0] ?? (f ? names(expressions(c))[0] : undefined) ?? "x";
    out.push(
      "가로축 $" +
        display(axis).trim() +
        "\\in [" +
        [c.settings.xmin, c.settings.xmax].join(", ") +
        "]$",
    );
    if (c.settings.op === "plot") {
      const parameters = Object.entries(c.settings.sliders)
        .filter(([, v]) => v.current !== "")
        .map(([k, v]) => "$" + display(k).trim() + "=" + v.current + "$");
      if (parameters.length) out.push("매개변수 " + parameters.join(", "));
    }
    if (g.holes.length)
      out.push(
        "제외점 " + g.holes.map((p) => "$(" + p.join(", ") + ")$").join(", "),
      );
    if (g.breaks.length) out.push("연결 끊김 " + g.breaks.join(", "));
    if (g.uncertain) out.push("일부 구간 연결 미확인");
    if (g.points.length) {
      const records = observationRows(c.settings.data);
      const body = g.points.map(([t, y, f], i) => {
        const [rawX, rawY] = records[i] ?? [];
        return (
          "| " +
          (rawX ?? t) +
          " | " +
          (rawY ?? y) +
          " | " +
          (f === null ? "정의되지 않음" : String(Number(f.toPrecision(8)))) +
          " |"
        );
      });
      out.push(
        [
          "| 가로 좌표 | 관측값 | 예측 (근사) |",
          "| ---: | ---: | ---: |",
          ...body,
        ].join("\n"),
      );
    }
  }
  const report = c.snapshot?.result.report;
  if (report && all) {
    const line = (r: string[]) =>
      "| " +
      r
        .map((v) => v.replaceAll("|", "\\|").replace(/[\r\n]/g, " "))
        .join(" | ") +
      " |";
    out.push(
      (c.settings.op === "sweep"
        ? "입력별 결과\n\n"
        : "결과표 · 수치 근사\n\n") +
        [
          line(report.headers),
          line(report.headers.map(() => "---")),
          ...report.rows.map(line),
        ].join("\n"),
    );
  }
  const field = c.snapshot?.result.field;
  if (field && all && c.settings.op === "surface") {
    const camera = c.camera ?? resetCamera,
      cut = section(field, camera);
    out.push(
      "곡면 시점 · 회전 " +
        camera.angle +
        "° · 기울기 " +
        camera.tilt +
        "° · 확대 " +
        camera.zoom +
        "배",
    );
    out.push(
      [
        "| " + cut.name + " | " + cut.variable + " | 높이 z (근사) |",
        "| --- | --- | --- |",
        ...cut.samples.map(
          (p) =>
            "| " +
            cut.fixed +
            " | " +
            p.position +
            " | " +
            (p.value ?? "미정의") +
            " |",
        ),
      ].join("\n"),
    );
  }
  if (field && all) {
    out.push(
      "좌표축 " +
        field.axes.join(", ") +
        " · 격자 " +
        field.n +
        " × " +
        field.n +
        " · 연결 보류 " +
        field.blocked.length,
    );
    for (const layer of field.layers)
      out.push(
        layer.label +
          " · " +
          (layer.kind === "open"
            ? "열린 경계"
            : layer.kind === "closed"
              ? "닫힌 경계"
              : layer.kind === "level"
                ? "등고선"
                : "등식"),
      );
    for (const m of field.markers)
      out.push(m.label + " (" + m.at.join(", ") + ")");
  }
  const heat = c.snapshot?.result.heat;
  if (heat && all) {
    const frame = Math.min(
      c.heatFrame ?? heat.times.length - 1,
      heat.times.length - 1,
    );
    out.push("열지도 선택 시각 · t = " + heat.times[frame]);
    const line = (r: (string | number)[]) => "| " + r.join(" | ") + " |";
    out.push(
      "위치별 온도 · 근사\n\n" +
        [
          line(["시간 / 위치", ...heat.positions]),
          line(["---", ...heat.positions.map(() => "---")]),
          ...heat.values.map((r, i) =>
            line([heat.times[i], ...r.map((v) => Number(v.toPrecision(9)))]),
          ),
        ].join("\n"),
    );
  }
  const charts = [
    c.snapshot?.result.chart,
    ...(c.snapshot?.result.charts ?? []),
  ];
  for (const chart of charts) {
    if (!chart || !all) continue;
    if (chart.breaks?.length)
      out.push(
        "선 연결 중단 · 표본 " + chart.breaks.map((i) => i + 1).join(", "),
      );
    const line = (r: (string | number)[]) => "| " + r.join(" | ") + " |";
    out.push(
      [
        line(chart.labels),
        line(chart.labels.map(() => "---")),
        ...chart.rows.map(line),
      ].join("\n"),
    );
  }
  for (const r of rows) {
    if (r.label && r.label !== c.snapshot?.result.title) out.push(r.label);
    if (formula(r)) out.push("$$\n" + formula(r) + "\n$$");
    for (const v of r.details ?? []) out.push(v.label + " $" + v.latex + "$");
    if (r.approximate)
      out.push("$\\approx " + r.approximate.decimal + "$ · " + precision(r));
    for (const cond of r.conditions.filter((x) => x.origin === "domain"))
      out.push("원식의 정의 조건은 $" + cond.latex + "$입니다.");
  }
  if (
    (all ||
      rows.some((r) => r.status === "partial" || r.status === "unresolved")) &&
    c.snapshot?.result.proof.length
  )
    out.push(
      "검산과 근거\n\n" +
        c.snapshot.result.proof.map((t) => "- " + t).join("\n"),
    );
  return out.join("\n\n");
}
export type ExportOptions = {
  includeSteps?: boolean;
  includeAssumptions?: boolean;
  includeProof?: boolean;
};
export function exportDoc(doc: Doc, opts: ExportOptions = {}) {
  const includeSteps = opts.includeSteps ?? true;
  const includeAssumptions = opts.includeAssumptions ?? true;
  const includeProof = opts.includeProof ?? true;
  const assumptions: string[] = [];
  if (includeAssumptions) {
    for (const c of doc.cells) {
      if (c.kind !== "math") continue;
      if (c.settings.assume.trim())
        assumptions.push(`- ${c.label ? c.label + ": " : ""}${c.settings.assume.trim()}`);
      for (const [k, d] of Object.entries(c.settings.table)) {
        const flags = [
          d.symmetric ? "대칭" : "",
          d.pd ? "양의 정부호" : "",
          d.psd ? "양의 준정부호" : "",
          d.invertible ? "가역" : "",
          d.fullColRank ? "full rank" : "",
        ].filter(Boolean);
        if (d.kind !== "scalar" || flags.length)
          assumptions.push(
            `- $${display(k).trim()}$: ${d.kind === "scalar" ? "스칼라" : `${d.rows}×${d.cols}`}${flags.length ? ` (${flags.join(", ")})` : ""}`,
          );
      }
    }
  }
  const sections = ["# " + doc.name];
  if (assumptions.length)
    sections.push("## 가정 및 기호 선언\n\n" + [...new Set(assumptions)].join("\n"));
  for (const [i, c] of doc.cells.entries()) {
    if (c.kind === "text") {
      sections.push(c.source);
      continue;
    }
    const heading =
      "## " +
      String(i + 1).padStart(2, "0") +
      " · " +
      (c.label?.trim() ? c.label.trim() + " (" + commands[c.settings.op] + ")" : commands[c.settings.op]);
    if (!includeSteps) {
      const rows = c.snapshot && !c.snapshot.stale ? c.snapshot.result.rows : [];
      const finals = rows.map((r) => (formula(r) ? "$$\n" + formula(r) + "\n$$" : "")).filter(Boolean);
      sections.push([heading, ...finals].join("\n\n"));
      continue;
    }
    const body = markdown(c, c.snapshot?.result.rows ?? [], includeProof);
    sections.push(heading + "\n\n" + body);
  }
  return sections.join("\n\n");
}
export type Selection = { c: Cell; r?: Row };
export function CopyDialog({
  selection,
  close,
}: {
  selection: Selection;
  close: () => void;
}) {
  const [mode, setMode] = useState("Markdown");
  const [status, setStatus] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const { c, r } = selection;
  const rows = r ? [r] : (c.snapshot?.result.rows ?? []);
  const plain =
    mode === "Markdown"
      ? markdown(c, rows, !r)
      : rows
          .map((x) =>
            [
              x.label ? "\\text{" + x.label + "}" : "",
              formula(x),
              ...(x.details ?? []).map(
                (v) => "\\text{" + v.label + "}=" + v.latex,
              ),
              x.approximate
                ? "\\approx " +
                  x.approximate.decimal +
                  "\\quad \\text{" +
                  precision(x) +
                  "}"
                : "",
            ]
              .filter(Boolean)
              .join("\\quad "),
          )
          .join("\n");
  async function copy() {
    try {
      if (mode === "렌더링" && box.current) {
        const html = box.current.innerHTML;
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([plain], { type: "text/plain" }),
          }),
        ]);
      } else await navigator.clipboard.writeText(plain);
      setStatus("복사했습니다.");
    } catch {
      setStatus("복사 권한을 확인하거나 내용을 직접 선택하세요.");
    }
  }
  return (
    <Modal title={r ? "선택한 답 복사" : "전체 복사"} close={close}>
      <div className="tabs">
        {["Markdown", "LaTeX", "렌더링"].map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={m === mode}
            onClick={() => {
              setMode(m);
              setStatus("");
            }}
          >
            {m}
          </button>
        ))}
      </div>
      {mode === "렌더링" ? (
        <div className="preview" ref={box}>
          {rows.map((x) => (
            <div key={x.id}>
              {x.label}
              <MathText text={formula(x)} block />
              {x.details?.map((v) => (
                <div key={v.id}>
                  {v.label}
                  <MathText text={v.latex} block />
                </div>
              ))}
              {x.approximate && (
                <>
                  ≈ {x.approximate.decimal} · {precision(x)}
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <textarea
          aria-label="복사 미리보기"
          className="preview"
          readOnly
          value={plain}
        />
      )}
      <div className="bar">
        <span role="status">{status}</span>
        <button type="button" className="primary" onClick={copy}>
          {status === "복사했습니다." ? <Check /> : <Copy />}복사하기
        </button>
      </div>
    </Modal>
  );
}
export function ExportDialog({ doc, close }: { doc: Doc; close: () => void }) {
  const [tab, setTab] = useState<"md" | TargetLang>("md");
  const [includeSteps, setIncludeSteps] = useState(true);
  const [includeAssumptions, setIncludeAssumptions] = useState(true);
  const [includeProof, setIncludeProof] = useState(true);
  const mdText = exportDoc(doc, {
    includeSteps,
    includeAssumptions,
    includeProof,
  });
  const codeResult = tab === "md" ? null : exportCode(doc, tab);
  const text = tab === "md" ? mdText : (codeResult?.code ?? "");
  const ext =
    tab === "md"
      ? ".md"
      : tab === "python"
        ? ".py"
        : tab === "r"
          ? ".R"
          : ".jl";
  const mime = tab === "md" ? "text/markdown" : "text/plain";
  const label =
    tab === "md"
      ? "Markdown 다운로드"
      : `${tab.toUpperCase()} 코드 다운로드`;
  return (
    <Modal title="문서 내보내기" close={close}>
      <div className="tabs">
        {(
          [
            ["md", "Markdown"],
            ["python", "Python"],
            ["r", "R"],
            ["julia", "Julia"],
          ] as const
        ).map(([key, name]) => (
          <button
            type="button"
            key={key}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === "md" && (
        <div className="line">
          <label>
            <input
              type="checkbox"
              checked={includeSteps}
              onChange={(e) => setIncludeSteps(e.target.checked)}
            />
            중간 식 포함
          </label>
          <label>
            <input
              type="checkbox"
              checked={includeAssumptions}
              onChange={(e) => setIncludeAssumptions(e.target.checked)}
            />
            가정 요약 포함
          </label>
          <label>
            <input
              type="checkbox"
              checked={includeProof}
              onChange={(e) => setIncludeProof(e.target.checked)}
            />
            검산 근거 포함
          </label>
        </div>
      )}
      {codeResult && codeResult.warnings.length > 0 && (
        <small role="status">
          수동 구현이 필요한 항목 {codeResult.warnings.length}건이 주석으로
          표시되었습니다.
        </small>
      )}
      <textarea className="preview" readOnly value={text} />
      <button
        type="button"
        className="primary"
        onClick={() => download(doc.name + ext, text, mime)}
      >
        <Download />
        {label}
      </button>
    </Modal>
  );
}
