import { useId } from "react";
import type { Plane } from "./model";

export function PlanePlot({ plane }: { plane: Plane }) {
  const id = useId();
  const {
    axes,
    range: [a, b, c, d],
    arrows,
    points,
    curves,
  } = plane;
  const x = (t: number) => 52 + (448 * (t - a)) / (b - a);
  const y = (t: number) => 462 - (448 * (t - c)) / (d - c);
  const palette = ["#006454", "#b94d15", "#4354a8", "#7d3478"];
  return (
    <div className="plane">
      <svg
        viewBox="0 0 536 510"
        style={{
          maxWidth: 600,
          width: "100%",
          height: "auto",
          display: "block",
          margin: "0 auto",
        }}
        role="img"
        aria-label={axes.join(" · ") + " 평면"}
      >
        <defs>
          <clipPath id={id}>
            <rect x="52" y="14" width="448" height="448" />
          </clipPath>
          <marker
            id={id + "a"}
            markerWidth="5"
            markerHeight="5"
            refX="4"
            refY="2.5"
            orient="auto"
          >
            <path d="M0 0L5 2.5L0 5Z" fill="context-stroke" />
          </marker>
        </defs>
        <rect
          x="52"
          y="14"
          width="448"
          height="448"
          fill="#fcfcfa"
          stroke="#ccd7d2"
        />
        <g clipPath={"url(#" + id + ")"}>
          <path
            d={"M52 " + y(0) + "h448 M" + x(0) + " 14v448"}
            stroke="#899893"
          />
          {arrows.map(([u, v, du, dv]) => {
            const dx = du / (b - a),
              dy = -dv / (d - c),
              norm = Math.hypot(dx, dy);
            return norm ? (
              <path
                key={u + "," + v}
                d={
                  "M" +
                  x(u) +
                  " " +
                  y(v) +
                  "l" +
                  (15 * dx) / norm +
                  " " +
                  (15 * dy) / norm
                }
                stroke="#9caaa5"
                markerEnd={"url(#" + id + "a)"}
              />
            ) : null;
          })}
          {curves.map((curve, i) => {
            const path = curve.points.map(([u, v]) => x(u) + "," + y(v));
            const mid = Math.floor(path.length / 2);
            return (
              <g key={curve.label} stroke={palette[i % palette.length]}>
                <polyline points={path.join(" ")} fill="none" strokeWidth="2" />
                {arrows.length > 0 && (
                  <>
                    <circle
                      cx={x(curve.points[0][0])}
                      cy={y(curve.points[0][1])}
                      r="4"
                      fill="white"
                      strokeWidth="2"
                    />
                    {mid > 0 && (
                      <path
                        d={"M" + path[mid - 1] + "L" + path[mid]}
                        strokeWidth="2"
                        markerEnd={"url(#" + id + "a)"}
                      />
                    )}
                  </>
                )}
              </g>
            );
          })}
          {points.map(([u, v], i) => (
            <circle key={i} cx={x(u)} cy={y(v)} r="5" fill="#182a30">
              <title>
                {u}, {v}
              </title>
            </circle>
          ))}
        </g>
        {[0, 0.25, 0.5, 0.75, 1].map((r) => (
          <g key={r} textAnchor="middle" fontSize="13">
            <text x={52 + 448 * r} y="481">
              {Number((a + r * (b - a)).toPrecision(4))}
            </text>
            <text x="26" y={466 - 448 * r}>
              {Number((c + r * (d - c)).toPrecision(4))}
            </text>
          </g>
        ))}
        <text x="276" y="503">
          {axes[0]}
        </text>
        <text x="34" y="42">
          {axes[1]}
        </text>
      </svg>
      <div className="line">
        {curves.map((curve, i) => (
          <span
            style={{ color: palette[i % palette.length] }}
            key={curve.label}
          >
            {curve.label}
          </span>
        ))}
      </div>
    </div>
  );
}
