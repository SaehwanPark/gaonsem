import { useId, useState } from "react";
import { ArrowLeft, ArrowRight, Minus, Plus, Table2 } from "lucide-react";
import {
  defaultSlider,
  graphNumber,
  observationRows,
  type Graph,
  type Settings,
  type Slider,
} from "./model";
import { display } from "./parser";
import { MathText } from "./shared";

type Change = (settings: Partial<Settings>, run?: boolean) => void;
function Parameter({
  name,
  slider,
  update,
  sample,
}: {
  name: string;
  slider: Slider;
  sample: (value?: string) => void;
  update: (next: Slider, run?: boolean) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const [min, max, step, value] = [
    slider.min,
    slider.max,
    slider.step,
    slider.current,
  ].map(graphNumber);
  const active =
    [min, max, step, value].every(Number.isFinite) &&
    min < max &&
    step > 0 &&
    min <= value &&
    value <= max;
  const commit = () => {
    if (draft !== undefined) {
      sample();
      update({ ...slider, current: draft }, true);
      setDraft(undefined);
    }
  };
  return (
    <div className="param">
      <MathText text={display(name)} />
      {(["current", "min", "max", "step"] as const).map((key, i) => (
        <label key={key}>
          {["값", "최소", "최대", "간격"][i]}
          <input
            aria-label={name + " " + key}
            value={slider[key]}
            onChange={(e) => update({ ...slider, [key]: e.target.value })}
          />
        </label>
      ))}
      {active && (
        <>
          <input
            type="range"
            aria-label={name + " 슬라이더"}
            min={min}
            max={max}
            step={step}
            value={draft ?? value}
            onChange={(e) => {
              setDraft(e.target.value);
              sample(e.target.value);
            }}
            onPointerCancel={() => {
              sample();
              setDraft(undefined);
            }}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
          />
          <output>{draft ?? value}</output>
        </>
      )}
    </div>
  );
}
export function PlotControls({
  s,
  params,
  change,
  sample,
}: {
  s: Settings;
  params: string[];
  sample: (patch?: Partial<Settings>) => void;
  change: Change;
}) {
  return (
    <div className="plot-controls">
      <div className="line">
        {(["xmin", "xmax", "ymin", "ymax"] as const).map((key, i) => (
          <label key={key}>
            {["가로 최소", "가로 최대", "세로 최소", "세로 최대"][i]}
            <input
              placeholder="자동"
              value={s[key]}
              onChange={(e) => change({ [key]: e.target.value })}
            />
          </label>
        ))}
      </div>
      {params.map((k) => (
        <Parameter
          key={k}
          name={k}
          slider={s.sliders[k] ?? defaultSlider}
          sample={(current) =>
            sample(
              current === undefined
                ? undefined
                : {
                    sliders: {
                      ...s.sliders,
                      [k]: { ...(s.sliders[k] ?? defaultSlider), current },
                    },
                  },
            )
          }
          update={(v, run) =>
            change({ sliders: { ...s.sliders, [k]: v } }, run)
          }
        />
      ))}
      <details open={!!s.data}>
        <summary>
          <Table2 /> 자료 추가 · 관측값
        </summary>
        <textarea
          aria-label="관측 자료"
          rows={4}
          value={s.data}
          placeholder={"x와 y를 두 열로 붙여 넣으세요.\n0   1\n1   3"}
          onChange={(e) => change({ data: e.target.value })}
        />
      </details>
    </div>
  );
}
function ticks(a: number, b: number) {
  const step = 10 ** Math.floor(Math.log10((b - a) / 5));
  const size =
    ([1, 2, 5, 10].find((v) => (b - a) / (step * v) <= 8) ?? 10) * step;
  if (!size) return [];
  return Array.from(
    { length: 10 },
    (_, i) => (Math.ceil(a / size) + i) * size,
  ).filter((t) => t >= a && t <= b);
}
const fmt = (x: number) => String(Number(x.toPrecision(6)));
export function Plot({
  g,
  change,
  disabled,
  data,
}: {
  g: Graph;
  change: Change;
  disabled: boolean;
  data: string;
}) {
  const [show, setShow] = useState(true);
  const [overlay, setOverlay] = useState(true);
  const records = observationRows(data);
  const clip = useId();
  const [a, b] = g.x,
    [c, d] = g.y;
  const projectX = (t: number) => (720 * (t - a)) / (b - a),
    projectY = (t: number) => (300 * (d - t)) / (d - c);
  function view(scale: number, pan = 0) {
    const center = (a + b) / 2 + pan * (b - a);
    change(
      {
        xmin: fmt(center - ((b - a) * scale) / 2),
        xmax: fmt(center + ((b - a) * scale) / 2),
      },
      true,
    );
  }
  return (
    <div className="chart">
      <div className="bar">
        <div className="line">
          <button
            type="button"
            aria-pressed={show}
            onClick={() => setShow(!show)}
          >
            <i />
            함수
          </button>
          {!!g.original.length && (
            <button
              type="button"
              aria-pressed={overlay}
              onClick={() => setOverlay(!overlay)}
            >
              <i className="dash" />
              원식 겹치기
            </button>
          )}
          {!!g.points.length && <span>◆ 관측값</span>}
        </div>
        <div className="line">
          <button
            type="button"
            disabled={disabled}
            aria-label="왼쪽 이동"
            onClick={() => view(1, -0.25)}
          >
            <ArrowLeft />
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-label="오른쪽 이동"
            onClick={() => view(1, 0.25)}
          >
            <ArrowRight />
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-label="축소"
            onClick={() => view(2)}
          >
            <Minus />
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-label="확대"
            onClick={() => view(0.5)}
          >
            <Plus />
          </button>
        </div>
      </div>
      <svg
        viewBox="-64 -18 820 362"
        role="img"
        aria-label="함수와 관측값의 좌표 그래프"
      >
        <defs>
          <clipPath id={clip}>
            <rect width="720" height="300" />
          </clipPath>
        </defs>
        <rect width="720" height="300" fill="#fff" />
        {ticks(a, b).map((t) => (
          <g key={t}>
            <line
              x1={projectX(t)}
              y1="0"
              x2={projectX(t)}
              y2="300"
              className={t === 0 ? "axis" : ""}
            />
            <text x={projectX(t)} y="325" textAnchor="middle">
              {fmt(t)}
            </text>
          </g>
        ))}
        {ticks(c, d).map((t) => (
          <g key={t}>
            <line
              y1={projectY(t)}
              x1="0"
              y2={projectY(t)}
              x2="720"
              className={t === 0 ? "axis" : ""}
            />
            <text y={projectY(t) + 5} x="-10" textAnchor="end">
              {fmt(t)}
            </text>
          </g>
        ))}
        <g clipPath={"url(#" + clip + ")"}>
          {g.breaks.map((t) => (
            <line
              key={t}
              x1={projectX(t)}
              x2={projectX(t)}
              y1={0}
              y2={300}
              strokeDasharray="4 4"
              className="split"
            />
          ))}
          {show &&
            g.paths.map((p, i) => <path key={i} d={p} className="curve" />)}
          {overlay &&
            g.original.map((p, i) => (
              <path key={i} d={p} className="curve raw" />
            ))}
        </g>
        <g>
          {g.points.map(
            ([t, y], i) =>
              t >= a &&
              t <= b &&
              y >= c &&
              y <= d && (
                <rect
                  key={i}
                  transform={
                    "translate(" +
                    projectX(t) +
                    " " +
                    projectY(y) +
                    ") rotate(45)"
                  }
                  x="-5"
                  y="-5"
                  width="10"
                  height="10"
                  fill="#e77c30"
                />
              ),
          )}
          {g.optima?.map(
            ([t, y], i) =>
              t >= a &&
              t <= b &&
              y >= c &&
              y <= d && (
                <circle
                  key={i}
                  cx={projectX(t)}
                  cy={projectY(y)}
                  r={6}
                  fill="#2154dc"
                >
                  <title>
                    최적점 ({fmt(t)}, {fmt(y)})
                  </title>
                </circle>
              ),
          )}
          {g.holes.map(
            ([t, y]) =>
              t >= a &&
              t <= b &&
              y >= c &&
              y <= d && (
                <circle
                  key={t}
                  cx={projectX(t)}
                  cy={projectY(y)}
                  r="6"
                  stroke="#2455d0"
                  strokeWidth="3"
                  fill="white"
                />
              ),
          )}
        </g>
      </svg>
      {g.breaks.map((t) => {
        const hole = g.holes.find(([h]) => h === t);
        return (
          <span className="notice" key={t}>
            {hole
              ? "○ 제외점 (" + fmt(t) + ", " + fmt(hole[1]) + ")"
              : "연결 끊김 · 가로 좌표 " + fmt(t)}
          </span>
        );
      })}
      {g.uncertain && <span className="notice">일부 구간 연결 미확인</span>}
      {!!g.points.length && (
        <details open>
          <summary>좌표표</summary>
          <table>
            <thead>
              <tr>
                <th>가로 좌표</th>
                <th>관측값</th>
                <th>예측 (근사)</th>
              </tr>
            </thead>
            <tbody>
              {g.points.map(([t, y, f], i) => (
                <tr key={i}>
                  <td>{records[i]?.[0] ?? t}</td>
                  <td>{records[i]?.[1] ?? y}</td>
                  <td>{f === null ? "정의되지 않음" : fmt(f)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
