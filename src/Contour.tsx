import { significant } from "./scale";
import { useId, useRef, useState } from "react";
import { download } from "./export";
import type { FieldPlot } from "./model";
const palette = [
  "#2450a7",
  "#b04407",
  "#6b36a9",
  "#137c78",
  "#a22d67",
  "#52751b",
];
const digits = (x: number) => significant(x, 6);
const round = (x: number) => Number(x.toFixed(2));
const ticks = [0, 0.25, 0.5, 0.75, 1];
const clamp = (v: number, n: number) => Math.max(0, Math.min(n, v));
// SVG restarts its dash pattern at every M. Join edges at shared vertices
// so the gaps remain visible even when a grid edge is shorter than a dash.
function contourPath(
  segments: FieldPlot["layers"][number]["segments"],
  xy: (x: number, y: number) => string,
) {
  const edges = new Map<string, Set<string>>();
  function connect(a: string, b: string) {
    if (!edges.has(a)) edges.set(a, new Set());
    edges.get(a)!.add(b);
  }
  for (const [x, y, u, v] of segments) {
    const a = xy(x, y),
      b = xy(u, v);
    if (a === b) continue;
    connect(a, b);
    connect(b, a);
  }
  const paths: string[] = [];
  function trace(start: string) {
    const points = [start];
    let p = start;
    while (true) {
      const outgoing = edges.get(p)!;
      const next = outgoing.values().next();
      if (next.done) break;
      const q = next.value;
      outgoing.delete(q);
      edges.get(q)!.delete(p);
      points.push(q);
      p = q;
    }
    paths.push("M" + points.join("L"));
  }
  for (const [p, links] of edges) if (links.size === 1) trace(p);
  for (const [p, links] of edges) while (links.size) trace(p);
  return paths.join("");
}

export function Contour({ field }: { field: FieldPlot }) {
  const {
    range: [a, b, c, d],
    axes,
    n,
    heights,
    region,
    layers,
    markers,
    blocked,
  } = field;
  const id = useId(),
    ref = useRef<SVGSVGElement>(null);
  const [disabled, setDisabled] = useState<string[]>([]);
  const [view, zoom] = useState({ scale: 1, u: 0.5, v: 0.5 });
  const [i, setI] = useState(Math.floor(n / 2)),
    [j, setJ] = useState(Math.floor(n / 2));
  const span = 1 / view.scale;
  const left = a + (b - a) * (view.u - span / 2),
    bottom = c + (d - c) * (view.v - span / 2);
  const width = (b - a) * span,
    height = (d - c) * span;
  const x = (u: number) => round(60 + (440 * (u - left)) / width);
  const y = (v: number) => round(460 - (440 * (v - bottom)) / height);
  const u = (k: number) => a + ((b - a) * k) / n,
    v = (k: number) => c + ((d - c) * k) / n;
  const xy = (a: number, b: number) => x(a) + "," + y(b);
  const visible = (key: string) => !disabled.includes(key);
  const toggle = (key: string, title: string, color: string) => (
    <button
      type="button"
      key={key}
      style={{ color }}
      aria-pressed={visible(key)}
      onClick={() =>
        setDisabled(
          visible(key) ? [...disabled, key] : disabled.filter((k) => k !== key),
        )
      }
    >
      {title}
    </button>
  );
  function magnify(scale: number) {
    const half = 0.5 / scale,
      center = (q: number) => Math.min(1 - half, Math.max(half, q / n));
    zoom({ scale, u: center(i), v: center(j) });
  }
  const z = heights[j][i];
  return (
    <section className="contour">
      <fieldset className="line legend" aria-label="표시할 항목">
        {!!region.length && toggle("area", "공통 영역", "#197556")}
        {layers.map((r, k) =>
          toggle(
            "line" + k,
            r.label +
              (r.kind === "open"
                ? " · 열린 경계"
                : r.kind === "closed"
                  ? " · 닫힌 경계"
                  : ""),
            palette[k % palette.length],
          ),
        )}
        {!!markers.length && toggle("points", "표시점", "#c32939")}
        {!!blocked.length && toggle("unknown", "연결 보류", "#62677b")}
      </fieldset>
      <svg
        ref={ref}
        role="img"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 540 512"
        aria-label={axes.join(" · ") + " 등고선과 영역"}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = (540 * (e.clientX - rect.left)) / rect.width,
            py = (512 * (e.clientY - rect.top)) / rect.height;
          setI(
            clamp(
              Math.round(
                (n * (left + (width * (px - 60)) / 440 - a)) / (b - a),
              ),
              n,
            ),
          );
          setJ(
            clamp(
              Math.round(
                (n * (bottom + (height * (460 - py)) / 440 - c)) / (d - c),
              ),
              n,
            ),
          );
        }}
      >
        <defs>
          <clipPath id={id}>
            <rect x="60" y="20" width="440" height="440" />
          </clipPath>
          <pattern
            id={id + "h"}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 6L6 0" stroke="#a3a8bc" />
          </pattern>
        </defs>
        <rect
          x="60"
          y="20"
          width="440"
          height="440"
          fill="#fcfdff"
          stroke="#c7d0e4"
        />
        {ticks.map((q) => (
          <g key={q} textAnchor="middle" fontSize="12">
            <path
              d={
                "M" + (60 + 440 * q) + " 20v440 M60 " + (460 - 440 * q) + "h440"
              }
              stroke="#dce2ef"
            />
            <text x={60 + 440 * q} y="482">
              {digits(left + width * q)}
            </text>
            <text x="28" y={464 - 440 * q}>
              {digits(bottom + height * q)}
            </text>
          </g>
        ))}
        <text x="280" y="504" textAnchor="middle">
          {axes[0]}
        </text>
        <text x="48" y="14">
          {axes[1]}
        </text>
        <g clipPath={"url(#" + id + ")"}>
          {visible("area") && !!region.length && (
            <path
              className="region"
              d={region
                .map((poly) => "M" + poly.map((p) => xy(...p)).join("L") + "Z")
                .join("")}
              fill="#95dcc8"
              fillOpacity=".65"
            />
          )}
          {visible("unknown") && (
            <path
              fill={"url(#" + id + "h)"}
              d={blocked
                .map(
                  (k) =>
                    "M" +
                    xy(u(k % n), v(Math.floor(k / n))) +
                    "h" +
                    round((440 * view.scale) / n) +
                    "v-" +
                    round((440 * view.scale) / n) +
                    "h-" +
                    round((440 * view.scale) / n) +
                    "Z",
                )
                .join("")}
            />
          )}
          <path
            d={"M60 " + y(0) + "h440 M" + x(0) + " 20v440"}
            stroke="#78869f"
            strokeWidth="1.2"
          />
          {layers.map(
            (line, k) =>
              visible("line" + k) && (
                <path
                  key={k}
                  className={"isoline " + line.kind}
                  d={contourPath(line.segments, xy)}
                  fill="none"
                  stroke={palette[k % palette.length]}
                  strokeWidth="2.4"
                  strokeDasharray={line.kind === "open" ? "5 5" : undefined}
                  strokeLinecap="round"
                />
              ),
          )}
          {visible("points") &&
            markers.map(({ at: [u, v], label }) => (
              <g key={label}>
                <circle
                  className="marker"
                  cx={x(u)}
                  cy={y(v)}
                  r="6"
                  stroke="white"
                  strokeWidth="2"
                  fill="#c32939"
                />
                <text
                  x={x(u) + 8}
                  y={y(v) - 8}
                  fill="#9b1831"
                  paintOrder="stroke"
                  stroke="white"
                  strokeWidth="3"
                  fontSize="12"
                >
                  {label}
                </text>
              </g>
            ))}
          <circle
            cx={x(u(i))}
            cy={y(v(j))}
            r="4"
            fill="none"
            stroke="#17264b"
            strokeWidth="1.7"
          />
        </g>
      </svg>
      <div className="line">
        <button
          type="button"
          disabled={view.scale === 4}
          onClick={() => magnify(view.scale * 2)}
        >
          좌표 중심 확대
        </button>
        <button
          type="button"
          disabled={view.scale === 1}
          onClick={() => magnify(view.scale / 2)}
        >
          축소
        </button>
        <button type="button" onClick={() => magnify(1)}>
          전체 범위
        </button>
        <button
          type="button"
          onClick={() => {
            if (ref.current)
              download(
                "등고선.svg",
                new XMLSerializer().serializeToString(ref.current),
                "image/svg+xml",
              );
          }}
        >
          SVG 저장
        </button>
      </div>
      <div className="line">
        <label>
          {axes[0]}{" "}
          <input
            type="range"
            min={0}
            max={n}
            value={i}
            aria-label="가로 좌표 조회"
            onChange={(e) => setI(Number(e.target.value))}
          />
        </label>
        <label>
          {axes[1]}{" "}
          <input
            type="range"
            min={0}
            max={n}
            value={j}
            aria-label="세로 좌표 조회"
            onChange={(e) => setJ(Number(e.target.value))}
          />
        </label>
      </div>
      <output>
        ({digits(u(i))}, {digits(v(j))}) ·{" "}
        {z === null
          ? "정의역 밖 또는 미확인"
          : field.hasHeight
            ? "높이 " + digits(z)
            : "표본 좌표"}
      </output>
      <small>그림을 누르거나 화살표 키로 가까운 격자점을 확인하세요.</small>
      {markers.map((m) => (
        <p key={m.label}>
          {m.label} ({m.at.map(digits).join(", ")})
        </p>
      ))}
    </section>
  );
}
