import { DataPreview } from "./DataPreview";
import { SubexprPicker } from "./SubexprPicker";
import { parameters } from "./options";
import { optimizing } from "./model";
import { Symbols } from "./Symbols";
import { suggestCommands } from "./commandCatalog";
import { lazy, Suspense, useRef, useState } from "react";
import {
  ArrowUpRight,
  Copy,
  Play,
  Square,
  Trash2,
  Plus,
  Unlink,
  AlertCircle,
  LoaderCircle,
} from "lucide-react";
import {
  cell,
  commands,
  type Cell,
  type Doc,
  type Graph,
  type Settings,
  type Row,
  type Value,
  type Op,
  prepare,
  expressions,
  symbols,
  follow,
} from "./model";
import { Diagnostic, tex, display, trig, functionTex } from "./parser";
import { MathText, Command } from "./shared";
import type { Run } from "./queue";
import { PlotControls } from "./Graph";
import { ResultView } from "./Result";
import type { Selection } from "./export";
const Visual = lazy(() => import("./Visual"));
type Props = {
  doc: Doc;
  c: Cell;
  number: string;
  status?: Run;
  saved: boolean;
  preview: (cell: Cell, apply: (g: Graph) => void) => void;
  blocked: boolean;
  parent?: string;
  upstream?: Cell;
  edit: (patch: Partial<Cell>, run?: boolean) => void;
  run: () => void;
  cancel: () => void;
  remove: () => void;
  add: (newCell: Cell) => void;
  copy: (s: Selection) => void;
};
export function analyze(c: Cell, doc?: Doc) {
  let latex = "",
    all: string[] = [],
    es: ReturnType<typeof expressions> = [];
  try {
    es = expressions(c, doc);
    latex = es.map((e) => tex(e)).join(",\\quad ");
    all = symbols(c, es);
    prepare(c, doc);
    return { latex, all, es };
  } catch (e) {
    return {
      latex,
      all,
      es,
      error:
        e instanceof Diagnostic ? e : new Diagnostic("입력 형식을 확인하세요."),
    };
  }
}
function message(run?: Run) {
  switch (run?.state) {
    case "running":
      return "계산 중 · 첫 실행에는 계산기를 준비합니다.";
    case "progress":
      return run.result.title;
    case "queued":
      return "대기 중";
    case "timeout":
      return "시간 초과 · 식을 나누어 실행하세요.";
    case "error":
      return run.message;
    case "unsupported":
      return "미지원 · " + run.message;
    case "cancelled":
      return "중단됨 · 다시 실행할 수 있습니다.";
    case "done":
      return "계산 완료";
  }
}
export function NotebookCell({
  c,
  doc,
  number,
  status,
  saved,
  preview,
  blocked,
  parent,
  upstream,
  edit,
  run,
  cancel,
  remove,
  add,
  copy,
}: Props) {
  const s = c.settings;
  const [draft, setDraft] = useState<{ rev: number; graph: Graph }>();
  const generation = useRef(0);
  function sample(patch?: Partial<Settings>) {
    const token = ++generation.current;
    if (!patch) {
      setDraft(undefined);
      return;
    }
    preview({ ...c, settings: { ...s, ...patch } }, (graph) => {
      if (generation.current === token) setDraft({ rev: c.rev, graph });
    });
  }
  const [assume, setAssume] = useState(!!s.assume);
  const source = useRef<HTMLTextAreaElement>(null);
  const last = useRef("");
  const { latex, all, es, error } = analyze(c, doc);
  const suggestions = suggestCommands({
    source: c.source,
    op: s.op,
    exprs: es,
    vars: all,
    table: s.table,
  });
  const selectOp = (op: Op) =>
    change({
      op,
      options: op === s.op ? s.options : {},
      vars: [],
      system: op === "complex" ? "complex" : op === "data" ? "real" : s.system,
    });
  if (latex) last.current = latex;
  const selected = s.vars.length
    ? s.vars
    : all.length === 1 ||
        (["contour", "surface"].includes(s.op) && all.length === 2)
      ? all
      : [];
  const hasVars = [
    "diff",
    "implicit",
    "sweep",
    "contour",
    "surface",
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
    "jacobian",
    "gradient",
    "differential",
    "hessian",
    "minimize",
    "maximize",
  ].includes(s.op);
  const params = all.filter((k) => !hasVars || !selected.includes(k));
  const busy =
    status?.state === "progress" ||
    status?.state === "running" ||
    status?.state === "queued";
  const change = (patch: Partial<Settings>, execute = false) =>
    edit({ settings: { ...s, ...patch } }, execute);
  function update(value: string) {
    const op =
      value.includes("=") && s.op === "exact"
        ? "solve"
        : !value.includes("=") && s.op === "solve"
          ? "exact"
          : s.op;
    const options = { ...s.options };
    if (
      op === "data" &&
      value.split(/\r?\n/, 1)[0] !== c.source.split(/\r?\n/, 1)[0]
    )
      delete options.columns;
    edit({
      source: value,
      sample: undefined,
      settings: { ...s, op, vars: [], options },
    });
  }
  function insertMath(value: string) {
    if (visual) {
      const mf = document
        .getElementById(c.id)
        ?.querySelector<import("mathlive").MathfieldElement>("math-field");
      mf?.focus();
      mf?.insert(value);
      return;
    }
    const input = source.current;
    if (!input) return;
    const pos = input.selectionStart + value.length;
    update(
      c.source.slice(0, input.selectionStart) +
        value +
        c.source.slice(input.selectionEnd),
    );
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(pos, pos);
    });
  }
  function focusError() {
    if (!error) return;
    if (error.field === "source" && c.visual) edit({ visual: false });
    requestAnimationFrame(() => {
      const el = document
        .getElementById(c.id)
        ?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          '[data-field="' + error.field + '"]',
        );
      el?.focus();
      if (el?.type === "text" || el?.type === "textarea")
        el.setSelectionRange(error.start, error.end);
    });
  }
  function reuse(r: Row, v: Value, op: Op, approx = false) {
    add(follow(c, r, v, op, approx));
  }
  const math = c.kind === "math";
  const visual =
    s.op !== "data" &&
    s.op !== "define" &&
    !c.uses?.length &&
    c.visual &&
    !/\n/.test(c.source);
  return (
    <article
      id={c.id}
      className={"cell " + (math ? "" : "note")}
      onKeyDownCapture={(e) => {
        if (
          math &&
          e.key === "Enter" &&
          e.shiftKey &&
          !e.nativeEvent.isComposing
        ) {
          e.preventDefault();
          e.stopPropagation();
          if (!busy) {
            if (error) focusError();
            else if (!blocked) run();
          }
        }
      }}
    >
      <div className="bar cell-head">
        <div className="line">
          <span className="ordinal">{number}</span>
          <b>{math ? "계산" : "설명"}</b>
          {c.copiedFrom && <a href={"#" + c.copiedFrom}>원식 사본</a>}
          {(c.ref || c.missing) && (
            <>
              {c.ref && (
                <a href={"#" + c.ref.cell}>
                  {c.snapshot?.result.rows[0]?.status === "inapplicable"
                    ? "원래 풀이 보기"
                    : (parent ?? "출처") + "의 답"}
                  <ArrowUpRight />
                </a>
              )}
              <button
                type="button"
                title="정확식과 조건을 유지하고 연결 끊기"
                onClick={() => edit({ ref: undefined, missing: false })}
              >
                <Unlink />
                독립 사본
              </button>
            </>
          )}
          {c.approx && <small>근사 입력 · 정확도 미확인</small>}
        </div>
        <div className="line">
          {math && s.op !== "data" && s.op !== "define" && !c.uses?.length && (
            <div className="tabs">
              <button
                type="button"
                aria-pressed={visual}
                disabled={
                  /\n/.test(c.source) || (!!c.source && !latex && !visual)
                }
                onClick={() => edit({ visual: true })}
              >
                수식
              </button>
              <button
                type="button"
                aria-pressed={!visual}
                onClick={() => edit({ visual: false })}
              >
                LaTeX
              </button>
            </div>
          )}
          <button
            type="button"
            aria-label="셀 복제"
            title="셀 복제"
            onClick={() =>
              add({
                ...c,
                id: crypto.randomUUID(),
                snapshot: undefined,
                ref: undefined,
                missing: false,
                rev: 0,
              })
            }
          >
            <Copy />
          </button>
          <button
            type="button"
            aria-label="셀 삭제"
            title="셀 삭제"
            onClick={remove}
          >
            <Trash2 />
          </button>
        </div>
      </div>
      {!math ? (
        <textarea
          aria-label="설명"
          placeholder="설명이나 메모를 적으세요."
          value={c.source}
          rows={Math.max(2, c.source.split("\n").length)}
          onChange={(e) => edit({ source: e.target.value })}
        />
      ) : (
        <>
          {blocked && upstream?.snapshot && !upstream.snapshot.stale && (
            <div className="line">
              <small>연결할 답 선택</small>
              {upstream.snapshot.result.rows.map((r) =>
                r.values.map((v) => (
                  <button
                    type="button"
                    key={r.id + v.id}
                    className="outline"
                    onClick={() => {
                      const link = follow(upstream, r, v, s.op);
                      edit({
                        source: link.source,
                        inherited: link.inherited,
                        related: link.related,
                        sample: link.sample,
                        ref: link.ref,
                        missing: false,
                        visual: false,
                        approx: link.approx,
                        settings: {
                          ...s,
                          original: link.settings.original,
                          vars: [],
                        },
                      });
                    }}
                  >
                    <MathText
                      text={[v.latex, ...r.conditions.map((t) => t.latex)].join(
                        ",\\;",
                      )}
                    />
                  </button>
                )),
              )}
            </div>
          )}
          {c.uses?.length ? (
            <div className="line">
              <small>사용한 함수</small>
              {c.uses.map((u) => (
                <a key={u.name} href={"#" + u.cell}>
                  {u.name}
                </a>
              ))}
            </div>
          ) : null}
          {c.reviewCalls && (
            <button
              type="button"
              onClick={() => edit({ reviewCalls: undefined })}
            >
              이전 문서의 삼각함수 해석 확인 · 곱셈은 *로 수정
            </button>
          )}
          {visual ? (
            <Suspense fallback={<p>편집기 준비 중…</p>}>
              <Visual
                latex={latex || c.source}
                change={update}
                locked={!!c.ref}
              />
            </Suspense>
          ) : (
            <textarea
              ref={source}
              data-field="source"
              aria-label={s.op === "data" ? "표 원문" : "LaTeX 원문"}
              spellCheck={false}
              className="source"
              readOnly={!!c.ref}
              rows={Math.min(12, Math.max(2, c.source.split("\n").length))}
              value={c.source}
              onChange={(e) => update(e.target.value)}
              placeholder={
                s.op === "define"
                  ? "함수 이름과 인수 예) f(x)=x^2+1"
                  : s.op === "data"
                    ? "x,y\n1,2\n2,4\n3,6"
                    : s.op === "moments"
                      ? "기댓값을 구할 식 g(x) 예) x"
                      : s.op === "distribution"
                        ? s.options.measure === "분위수"
                          ? "누적확률 예) 0.975"
                          : "평가할 값 예) 0"
                        : s.op === "bellman"
                          ? "보상 행렬 · 상태 행 × 행동 열  예) [2]"
                          : "수식을 입력하세요.  예) (x^2-1)/(x-1)"
              }
            />
          )}
          {s.op === "data" && (
            <DataPreview
              c={c}
              update={update}
              select={(columns) =>
                change({ options: { ...s.options, columns } })
              }
            />
          )}
          {c.sample && (
            <small>
              자료 열 · {c.sample.columns.join(", ")} · {c.sample.used.length}행
              사용{" "}
              {c.sample.excluded.length > 0
                ? "· 제외 " + c.sample.excluded.join(", ")
                : ""}
            </small>
          )}
          {!c.ref && s.op !== "data" && (
            <div className="line">
              <select
                aria-label="함수 삽입"
                value=""
                onChange={(event) => {
                  const name = event.target.value;
                  if (name)
                    insertMath(
                      visual
                        ? functionTex(name) + "\\left(#0\\right)"
                        : name + "(x)",
                    );
                }}
              >
                <option value="">함수 · 라디안</option>
                {trig.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
              <small>상수</small>
              <button
                type="button"
                title="원주율"
                onClick={() => insertMath("\\pi ")}
              >
                π
              </button>
              <button
                type="button"
                title="자연상수"
                onClick={() => insertMath("\\mathrm{e}")}
              >
                ℯ
              </button>
              <small>변수는 e, {"\\varpi"}</small>
            </div>
          )}
          {s.op === "solve" && !c.ref && (
            <button
              type="button"
              onClick={() => {
                edit({ visual: false, source: c.source + "\n" });
                requestAnimationFrame(() => {
                  source.current?.focus();
                  source.current?.setSelectionRange(
                    c.source.length + 1,
                    c.source.length + 1,
                  );
                });
              }}
            >
              <Plus />식 추가
            </button>
          )}
          {s.op !== "data" && (latex || last.current) && (
            <div className="interpret">
              <small>{latex ? "해석" : "이전 해석"}</small>
              <MathText text={latex || last.current} />
              {hasVars && !!params.length && (
                <small>
                  매개변수{" "}
                  {params.map((k) => (
                    <MathText key={k} text={display(k)} />
                  ))}
                </small>
              )}
              {c.inherited.map((t) => (
                <span className="tag" key={t.origin + t.source}>
                  <MathText text={t.latex} />
                </span>
              ))}
            </div>
          )}
          {!!all.length && (
            <Symbols
              keys={all}
              table={s.table}
              change={(table) => change({ table })}
            />
          )}
          <div className="controls line">
            <Command value={s.op} select={selectOp} />
            {suggestions.ops.length > 0 && (
              <fieldset className="line suggestions" aria-label="추천 연산">
                <small>추천</small>
                {suggestions.ops.map((op) => (
                  <button
                    type="button"
                    key={op}
                    aria-pressed={s.op === op}
                    onClick={() => selectOp(op)}
                  >
                    {commands[op]}
                  </button>
                ))}
              </fieldset>
            )}
            {all.length > 0 &&
              ["exact", "simplify", "plot", "numeric", "substitute"].includes(
                s.op,
              ) &&
              s.system === "real" && (
                <button
                  type="button"
                  onClick={() => {
                    const copy = cell(c.source, {
                      ...s,
                      op: "sweep",
                      options: {},
                      vars: all.length === 1 ? all : [],
                    });
                    add({
                      ...copy,
                      uses: c.uses,
                      approx: c.approx,
                      inherited: c.inherited,
                      copiedFrom: c.id,
                    });
                  }}
                >
                  반복 표 만들기
                </button>
              )}
            {optimizing(s.op) && all.length === 2 && (
              <button
                type="button"
                onClick={() =>
                  add({
                    ...cell(c.source, {
                      ...s,
                      op: "contour",
                      options: {
                        extremum: s.op === "minimize" ? "최소점" : "최대점",
                      },
                    }),
                    uses: c.uses,
                    copiedFrom: c.id,
                  })
                }
              >
                최적점과 등고선
              </button>
            )}
            {hasVars && !!all.length && (
              <div data-field="vars" className="line variables">
                <small>
                  {s.op === "solve"
                    ? "미지수"
                    : s.op === "plot"
                      ? "가로축"
                      : optimizing(s.op)
                        ? "결정변수"
                        : "변수"}
                </small>
                {all.map((k) => (
                  <button
                    type="button"
                    key={k}
                    aria-label={"변수 " + k}
                    aria-pressed={selected.includes(k)}
                    onClick={() =>
                      change({
                        vars: [
                          "root",
                          "inequality",
                          "contour",
                          "surface",
                          "solve",
                          "jacobian",
                          "gradient",
                          "hessian",
                          "minimize",
                          "maximize",
                        ].includes(s.op)
                          ? s.vars.includes(k)
                            ? s.vars.filter((v) => v !== k)
                            : [...s.vars, k]
                          : [k],
                      })
                    }
                  >
                    <MathText text={display(k)} />
                    {selected.length > 1 && selected.includes(k) && (
                      <sup>{selected.indexOf(k) + 1}</sup>
                    )}
                  </button>
                ))}
              </div>
            )}
            {parameters(s.op, s.options).map((f) => {
              const props = {
                "data-field": f.key,
                "aria-label": f.label,
                id: c.id + "-" + f.key,
                value: s.options[f.key] ?? f.initial,
                onChange: (
                  event: React.ChangeEvent<
                    HTMLInputElement | HTMLSelectElement
                  >,
                ) =>
                  change({
                    options: { ...s.options, [f.key]: event.target.value },
                  }),
              };
              return (
                <label htmlFor={props.id} key={f.key}>
                  {f.label}
                  {f.choices ? (
                    <select {...props}>
                      {f.choices.map((choice) => (
                        <option key={choice}>{choice}</option>
                      ))}
                    </select>
                  ) : (
                    <input {...props} />
                  )}
                </label>
              );
            })}
            {s.op === "substitute" && (
              <label>
                대입값
                <input
                  data-field="bindings"
                  value={s.bindings}
                  onChange={(e) => change({ bindings: e.target.value })}
                  placeholder={all
                    .map((x, i) => display(x) + "=" + (i + 1))
                    .join(", ")}
                />
              </label>
            )}
            {s.op === "numeric" && (
              <label>
                유효 자릿수
                <input
                  type="number"
                  min={1}
                  max={1000}
                  data-field="digits"
                  value={s.digits || ""}
                  onChange={(e) => change({ digits: Number(e.target.value) })}
                />
              </label>
            )}
            {s.op === "diff" && (
              <label>
                차수
                <input
                  type="number"
                  min={1}
                  max={50}
                  data-field="order"
                  value={s.order || ""}
                  onChange={(e) => change({ order: Number(e.target.value) })}
                />
              </label>
            )}
            <select
              data-field="system"
              aria-label="수 체계"
              disabled={!!c.ref}
              value={s.system}
              onChange={(e) =>
                change({
                  system: e.target.value === "complex" ? "complex" : "real",
                  vars: [],
                })
              }
            >
              <option value="real">ℝ 실수</option>
              <option value="complex">ℂ 복소수</option>
            </select>
            {s.system === "complex" && <small>허수단위 i · 변수는 i_1</small>}
            <button
              type="button"
              aria-expanded={assume}
              onClick={() => setAssume(!assume)}
            >
              <Plus />
              가정{s.assume && !assume ? " 있음" : ""}
            </button>
          </div>
          {(optimizing(s.op) || s.op === "contour") && (
            <label className="wide">
              제약
              <input
                data-field="constraints"
                aria-label="제약"
                placeholder="예) 0<x<1 또는 x+y=1, y>=0"
                value={s.constraints}
                onChange={(e) => change({ constraints: e.target.value })}
              />
            </label>
          )}
          {assume && (
            <label className="wide">
              가정
              <input
                data-field="assume"
                placeholder="x>0, a!=0, n∈ℤ"
                value={s.assume}
                onChange={(e) => change({ assume: e.target.value })}
              />
            </label>
          )}
          {s.op === "transform" &&
            (() => {
              try {
                const parsed = expressions(c, doc)[0];
                return (
                  <SubexprPicker
                    expr={parsed}
                    selected={s.options.path ?? ""}
                    onSelect={(path) =>
                      change({ options: { ...s.options, path } })
                    }
                  />
                );
              } catch {
                return null;
              }
            })()}
          {s.op === "plot" && (
            <PlotControls
              s={s}
              params={params}
              change={change}
              sample={sample}
            />
          )}
          <div className="bar execute">
            <div role="status" className="feedback">
              {blocked ? (
                <span className="notice">
                  출처 필요 · 원래 풀이에서 답을 다시 선택하세요.
                </span>
              ) : error && c.source ? (
                <button type="button" className="error" onClick={focusError}>
                  <AlertCircle />
                  {error.field === "source"
                    ? "위치 " + (error.start + 1) + " · "
                    : ""}
                  {error.message}
                </button>
              ) : status ? (
                <span className={status.state === "done" ? "sr" : ""}>
                  {busy && <LoaderCircle className="spin" />}
                  {message(status)}
                </span>
              ) : null}
            </div>
            {busy ? (
              <button type="button" className="cancel" onClick={cancel}>
                <Square />
                취소
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={!!error || blocked}
                onClick={run}
              >
                <Play fill="currentColor" />
                실행 <kbd>⇧ Enter</kbd>
              </button>
            )}
          </div>
          <ResultView
            updateView={(camera) => edit({ camera })}
            preview={draft?.rev === c.rev ? draft.graph : undefined}
            c={c}
            saved={saved}
            copy={copy}
            change={change}
            follow={reuse}
            selectFrame={(heatFrame) => edit({ heatFrame })}
          />
        </>
      )}
    </article>
  );
}
