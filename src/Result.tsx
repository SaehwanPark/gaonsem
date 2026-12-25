import { Surface } from "./Surface";
import { Contour } from "./Contour";
import { HeatMap } from "./HeatMap";
import { PlanePlot } from "./PlanePlot";
import { SeriesChart } from "./SeriesChart";
import { Copy, CheckCircle2, GitBranch } from "lucide-react";
import { type Selection, precision } from "./export";
import { Plot } from "./Graph";
import {
  engine,
  type Cell,
  type Graph,
  type Op,
  type Settings,
  type Value,
  type Row,
  commands,
} from "./model";
import { names, parse } from "./parser";
import { Command, MathText } from "./shared";

type Actions = {
  updateView: (camera: NonNullable<Cell["camera"]>) => void;
  c: Cell;
  saved: boolean;
  selectFrame: (frame: number) => void;
  preview?: Graph;
  copy: (s: Selection) => void;
  change: (s: Partial<Settings>, run?: boolean) => void;
  follow: (r: Row, v: Value, op: Op, approx?: boolean) => void;
};
function Next({
  complex,
  v,
  r,
  follow,
  declared,
}: {
  complex: boolean;
  v: Value;
  r: Row;
  follow: Actions["follow"];
  declared?: ReadonlySet<string>;
}) {
  let count = 0;
  try {
    count = names([parse(v.source, "source", undefined, declared)]).length;
  } catch {
    return null;
  }
  if (r.region)
    return (
      <button type="button" onClick={() => follow(r, v, "multiple")}>
        영역으로 반복 적분
      </button>
    );
  const ops: Op[] = complex
    ? count
      ? ["substitute"]
      : ["complex"]
    : v.source.startsWith("[")
      ? count
        ? ["substitute"]
        : []
      : count > 0
        ? count === 1
          ? ["substitute", "plot", "diff"]
          : ["substitute", "diff"]
        : ["numeric"];
  return (
    <div className="line next">
      {r.values.length > 1 && (
        <MathText text={(v.label ? v.label + "=" : "") + v.latex} />
      )}
      {r.sample && r.sample.columns.length <= 2 && (
        <button type="button" onClick={() => follow(r, v, "dft")}>
          스펙트럼
        </button>
      )}
      {r.sample && r.sample.columns.length === 1 && (
        <button type="button" onClick={() => follow(r, v, "mle")}>
          최대우도
        </button>
      )}
      {r.sample && r.sample.columns.length >= 2 && (
        <button type="button" onClick={() => follow(r, v, "ols")}>
          선형회귀
        </button>
      )}
      {r.sample && r.sample.columns.length <= 2 && (
        <button type="button" onClick={() => follow(r, v, "test")}>
          가설검정
        </button>
      )}
      {r.sample && (
        <button type="button" onClick={() => follow(r, v, "stats")}>
          기술통계
        </button>
      )}
      {r.sample && (
        <button type="button" onClick={() => follow(r, v, "exact")}>
          상수 행렬로 변환
        </button>
      )}
      {r.truncated && (
        <button type="button" onClick={() => follow(r, v, "exact")}>
          근삿값 사용
        </button>
      )}
      {r.status === "optimal" && count > 0 && !v.source.startsWith("[") && (
        <button type="button" onClick={() => follow(r, v, "statics")}>
          비교정태
        </button>
      )}
      {ops.map((op) => (
        <button type="button" key={op} onClick={() => follow(r, v, op)}>
          {commands[op]}
        </button>
      ))}
      <Command
        label="더 보기"
        value="exact"
        select={(op) => follow(r, v, op)}
      />
    </div>
  );
}
export function ResultView({
  c,
  updateView,
  saved,
  selectFrame,
  copy,
  change,
  follow,
  preview,
}: Actions) {
  const snap = c.snapshot;
  if (!snap) return null;
  const { result, stale } = snap;
  return (
    <section className={"result" + (stale ? " stale" : "")} aria-label="결과">
      <div className="bar">
        <h3>
          {result.rows.length > 1 ? <GitBranch /> : <CheckCircle2 />}
          {c.settings.op === "data" &&
            c.settings.options.dataName?.trim() &&
            c.settings.options.dataName.trim() + " · "}
          {result.title}
        </h3>
        {stale ? (
          <span className="notice">재계산 필요</span>
        ) : (
          <div className="line">
            {saved && (
              <small>
                저장 당시 · {snap.version}
                {snap.version !== engine ? " · 현재 엔진과 다름" : ""}
              </small>
            )}
            {result.explore?.values.map((v) => (
              <button
                type="button"
                key={v.id}
                onClick={() => {
                  if (result.explore) follow(result.explore, v, "plot");
                }}
              >
                좌변 − 우변 그래프
              </button>
            ))}
            {result.rows.length > 1 && (
              <button type="button" onClick={() => copy({ c })}>
                <Copy />
                전체 복사
              </button>
            )}
          </div>
        )}
      </div>
      {result.report && (
        <section className="dataset report">
          <div className="data-scroll">
            <table>
              <caption>
                {c.settings.op === "sweep"
                  ? "입력별 결과"
                  : "결과표 · 수치 근사"}
              </caption>
              <thead>
                <tr>
                  {result.report.headers.map((v, i) => (
                    <th key={i} scope="col">
                      {v}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.report.rows.map((record, i) => (
                  <tr key={i}>
                    {record.map((v, j) =>
                      j === 0 ? (
                        <th key={j} scope="row">
                          {v}
                        </th>
                      ) : (
                        <td key={j}>{v}</td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {result.rows.map((r) => (
        <div key={r.id} className="answer">
          <div className="conclusion">
            {r.label && r.label !== result.title && <small>{r.label}</small>}
            {r.answer && <MathText block text={r.answer} />}
            {r.approximate && (
              <>
                <strong className="decimal">≈ {r.approximate.decimal}</strong>
                <small>{precision(r)}</small>
              </>
            )}
          </div>
          <div className="conditions">
            {!!r.conditions.length && <small>적용 조건</small>}
            {r.conditions.map((t) => (
              <MathText key={t.origin + t.source} text={t.latex} />
            ))}
          </div>
          {!stale && (
            <div className="actions">
              {r.values.map((v) => (
                <Next
                  complex={c.settings.system === "complex"}
                  key={v.id}
                  v={v}
                  r={r}
                  follow={follow}
                  declared={
                    c.uses?.length
                      ? new Set(c.uses.map((u) => u.name))
                      : undefined
                  }
                />
              ))}
              {r.approximate && (
                <button
                  type="button"
                  onClick={() =>
                    follow(
                      r,
                      {
                        id: "decimal",
                        label: "",
                        latex: r.approximate?.decimal ?? "",
                        source: (r.approximate?.decimal ?? "").replace(
                          /E([+-]?\d+)/i,
                          "*10^($1)",
                        ),
                      },
                      "exact",
                      true,
                    )
                  }
                >
                  근삿값 사용
                </button>
              )}
              <button type="button" onClick={() => copy({ c, r })}>
                <Copy />
                복사
              </button>
            </div>
          )}
          {!!r.details?.length && (
            <div className="metrics">
              {r.details.map((v) => (
                <div key={v.id}>
                  <small>{v.label}</small>
                  <MathText text={v.latex} block />
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
      {result.field && c.settings.op === "surface" && (
        <Surface
          key={snap.id + "surface"}
          field={result.field}
          camera={c.camera}
          update={updateView}
        />
      )}
      {result.field && <Contour key={snap.id} field={result.field} />}
      {result.heat && (
        <HeatMap
          key={snap.id}
          heat={result.heat}
          frame={c.heatFrame}
          choose={selectFrame}
        />
      )}
      {result.plane && <PlanePlot plane={result.plane} />}
      {result.chart && <SeriesChart key={snap.id} chart={result.chart} />}
      {result.charts?.map((chart, i) => (
        <SeriesChart key={snap.id + i} chart={chart} />
      ))}
      {result.graph && (
        <>
          {preview && (
            <small>슬라이더 미리보기 · 놓으면 값을 확정합니다.</small>
          )}
          <Plot
            g={preview ?? result.graph}
            data={stale ? "" : c.settings.data}
            change={change}
            disabled={stale || !!preview}
          />
        </>
      )}
      {!!result.proof.length && (
        <details>
          <summary>검산과 근거</summary>
          <ul>
            {result.proof.map((t, i) => (
              <li key={i}>
                {t
                  .split("$")
                  .map((piece, n) =>
                    n % 2 ? <MathText key={n} text={piece} /> : piece,
                  )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
