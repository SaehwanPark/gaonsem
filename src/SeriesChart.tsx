import { fraction, significant } from "./scale";
import { useState } from "react";
import type { Chart } from "./model";

const colors = [
  "#126a59",
  "#ba5423",
  "#4055ad",
  "#982668",
  "#71811c",
  "#887032",
];
const fmt = (n: number) => significant(n, 8);
function tick(n: number) {
  const s = significant(n, 4);
  return s.length > 7 ? n.toExponential(1).replace("e+", "e") : s;
}
export function SeriesChart({ chart }: { chart: Chart }) {
  const { labels, rows } = chart;
  const [selected, select] = useState(rows.length - 1);
  const axis = (x: number) => (chart.logX ? Math.log10(x) : x);
  const xs = rows.map((r) => r[0]),
    ys = rows.flatMap((r) => r.slice(1));
  const min = Math.min(...ys),
    max = Math.max(...ys),
    a = Math.min(...xs.map(axis)),
    b = Math.max(...xs.map(axis));
  const x = (t: number) => 82 + 600 * fraction(axis(t), a, b);
  const y = (v: number) => 255 - 226 * fraction(v, min, max);
  const at = Math.min(selected, rows.length - 1);
  const current = rows[at];
  const cuts = new Set(chart.breaks);
  const segments: number[][][] = [[]];
  rows.forEach((r, i) => {
    if (cuts.has(i)) segments.push([]);
    segments[segments.length - 1].push(r);
  });
  return (
    <section className="series">
      <div className="line">
        {labels.slice(1).map((label, i) => (
          <b key={label} style={{ color: colors[i % colors.length] }}>
            {label.startsWith("기호해 ") ? "┄" : "━"} {label}
          </b>
        ))}
        <small>
          가로축 {labels[0]} {chart.logX ? "· 로그 눈금" : ""} · 근사
        </small>
      </div>
      <svg
        viewBox="0 0 720 296"
        role="img"
        aria-label={labels.join(" · ") + " 경로"}
        onPointerDown={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const px = (720 * (event.clientX - bounds.left)) / bounds.width;
          select(
            xs.reduce(
              (best, t, i) =>
                Math.abs(x(t) - px) < Math.abs(x(xs[best]) - px) ? i : best,
              0,
            ),
          );
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <path stroke="#d7dfdc" d={"M82 " + (29 + 226 * f) + "h600"} />
            <text x="75" y={34 + 226 * f} textAnchor="end">
              {tick((1 - f) * max + f * min)}
            </text>
            <text x={82 + 600 * f} y="279" textAnchor="middle">
              {tick(
                chart.logX ? 10 ** ((1 - f) * a + f * b) : (1 - f) * a + f * b,
              )}
            </text>
          </g>
        ))}
        <path
          stroke="#65736e"
          strokeDasharray="4 4"
          d={"M" + x(current[0]) + " 25v234"}
        />
        {labels.slice(1).map((label, i) => (
          <g key={label} fill={colors[i % colors.length]}>
            {segments.map((segment, j) => (
              <polyline
                key={j}
                fill="none"
                stroke={colors[i % colors.length]}
                strokeWidth="2.3"
                strokeDasharray={
                  label.startsWith("기호해 ") ? "7 7" : undefined
                }
                points={segment
                  .map((r) => x(r[0]) + "," + y(r[i + 1]))
                  .join(" ")}
              />
            ))}
            {chart.discrete &&
              rows.map((r) => (
                <circle key={r[0]} cx={x(r[0])} cy={y(r[i + 1])} r="2" />
              ))}
            <circle cx={x(current[0])} cy={y(current[i + 1])} r="4" />
          </g>
        ))}
      </svg>
      <input
        aria-label="표본 선택"
        type="range"
        min="0"
        max={rows.length - 1}
        value={at}
        onChange={(e) => select(Number(e.target.value))}
      />
      <table>
        <thead>
          <tr>
            {labels.map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {current.map((v, i) => (
              <td key={labels[i]}>{fmt(v)}</td>
            ))}
          </tr>
        </tbody>
      </table>
      {chart.discrete && (
        <SampleTable chart={chart} index={at} select={select} />
      )}
    </section>
  );
}

function SampleTable({
  chart,
  index,
  select,
}: {
  chart: Chart;
  index: number;
  select: (i: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>전체 표본 · {chart.rows.length}개</summary>
      {open && (
        <div style={{ maxHeight: "20rem", overflow: "auto" }}>
          <table aria-label="전체 표본">
            <thead>
              <tr>
                {chart.labels.map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chart.rows.map(([t, ...values], i) => (
                <tr key={i}>
                  <th scope="row">
                    <button
                      type="button"
                      aria-pressed={index === i}
                      onClick={() => select(i)}
                    >
                      {fmt(t)}
                    </button>
                  </th>
                  {values.map((v, k) => (
                    <td key={chart.labels[k + 1]}>{fmt(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
