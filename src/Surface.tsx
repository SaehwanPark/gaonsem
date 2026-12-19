import { significant } from "./scale";
import { useId, useMemo, useRef, useState } from "react";
import type { Camera, FieldPlot } from "./model";
import { heightColor, project, resetCamera, section } from "./mesh";
import { SeriesChart } from "./SeriesChart";
import { download } from "./export";

const fmt = (n: number) => significant(n, 7);
export function Surface({
  field,
  camera = resetCamera,
  update,
}: {
  field: FieldPlot;
  camera?: Camera;
  update: (c: Camera) => void;
}) {
  const gradient = useId();
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; start: Camera } | null>(null);
  const [draft, rotate] = useState<Camera>();
  const current = draft ?? camera;
  const mesh = useMemo(() => project(field, current), [field, current]);
  const cut = section(field, camera);
  const index = Math.round(camera.position * field.n);
  return (
    <section className="surface">
      <svg
        ref={svg}
        role="img"
        aria-label={
          field.axes.join(" · ") +
          " 함수 곡면 · 높이 z " +
          fmt(mesh.low) +
          " ~ " +
          fmt(mesh.high)
        }
        viewBox="0 0 640 498"
        xmlns="http://www.w3.org/2000/svg"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, start: camera };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const { x, y, start } = drag.current;
          rotate({
            ...start,
            angle: (((start.angle + e.clientX - x) % 360) + 360) % 360,
            tilt: Math.min(85, Math.max(5, start.tilt + (e.clientY - y) * 0.5)),
          });
        }}
        onPointerUp={() => {
          if (drag.current && draft) update(draft);
          drag.current = null;
          rotate(undefined);
        }}
        onPointerCancel={() => {
          drag.current = null;
          rotate(undefined);
        }}
      >
        <rect width="640" height="455" fill="#fcfdff" />
        <path d={mesh.plane} stroke="#d1ddea" fill="none" />
        <g className="mesh">
          {mesh.faces.map((f, i) => (
            <path
              key={i}
              d={f.path}
              fill={f.fill}
              stroke={f.fill}
              strokeWidth=".6"
            />
          ))}
        </g>
        <path d={mesh.frame} stroke="#2c3b51" fill="none" strokeWidth="1.6" />
        {mesh.labels.map((p, i) => {
          const [x, y] = p.split(",");
          return (
            <text
              key={i}
              x={x}
              y={y}
              fill="#18223c"
              stroke="white"
              strokeWidth={3}
              paintOrder="stroke"
              fontSize={17}
              textAnchor="middle"
            >
              {[...field.axes, "z"][i]}
            </text>
          );
        })}
        <defs>
          <linearGradient id={gradient}>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => (
              <stop
                key={t}
                offset={t}
                stopColor={heightColor(mesh.low === mesh.high ? 0.5 : t)}
              />
            ))}
          </linearGradient>
        </defs>
        <g fill="#18223c" fontSize="20">
          <rect y="455" width="640" height="43" fill="#fcfdff" />
          <text x="12" y="482" fontWeight="bold">
            높이 z
          </text>
          <text x="250" y="482" textAnchor="end">
            {fmt(mesh.low)}
          </text>
          <rect
            x="263"
            y="467"
            width="180"
            height="16"
            fill={"url(#" + gradient + ")"}
          />
          <text x="456" y="482">
            {fmt(mesh.high)}
          </text>
        </g>
      </svg>
      <small>
        그림을 끌거나 아래 슬라이더와 방향키로 시점을 조정하세요. 높이는 색과
        세로축에 표시됩니다.
      </small>
      <div className="line">
        <label>
          회전 {Math.round(current.angle)}°
          <input
            type="range"
            aria-label="곡면 회전"
            min={0}
            max={360}
            value={current.angle}
            onChange={(e) =>
              update({ ...camera, angle: Number(e.target.value) })
            }
          />
        </label>
        <label>
          기울기 {Math.round(current.tilt)}°
          <input
            type="range"
            aria-label="곡면 기울기"
            min={5}
            max={85}
            value={current.tilt}
            onChange={(e) =>
              update({ ...camera, tilt: Number(e.target.value) })
            }
          />
        </label>
        <label>
          확대 {current.zoom}배
          <input
            type="range"
            aria-label="곡면 확대"
            min={0.5}
            max={2.5}
            step={0.1}
            value={camera.zoom}
            onChange={(e) =>
              update({ ...camera, zoom: Number(e.target.value) })
            }
          />
        </label>
        <button
          type="button"
          onClick={() =>
            update({
              ...resetCamera,
              axis: camera.axis,
              position: camera.position,
            })
          }
        >
          시점 초기화
        </button>
        <button
          type="button"
          onClick={() => {
            if (svg.current)
              download(
                "곡면.svg",
                new XMLSerializer().serializeToString(svg.current),
                "image/svg+xml",
              );
          }}
        >
          곡면 SVG 저장
        </button>
      </div>
      <div className="line">
        <label>
          단면{" "}
          <select
            aria-label="고정 축"
            value={camera.axis}
            onChange={(e) =>
              update({ ...camera, axis: e.target.value === "x" ? "x" : "y" })
            }
          >
            <option value="x">{field.axes[0]} 고정</option>
            <option value="y">{field.axes[1]} 고정</option>
          </select>
        </label>
        <input
          type="range"
          aria-label="고정 좌표"
          min={0}
          max={field.n}
          value={index}
          onChange={(e) =>
            update({ ...camera, position: Number(e.target.value) / field.n })
          }
        />
        <output>
          {cut.name} = {fmt(cut.fixed)}
        </output>
      </div>
      {cut.chart.rows.length ? (
        <SeriesChart key={camera.axis + index} chart={cut.chart} />
      ) : (
        <p>이 단면에는 유효 표본이 없습니다.</p>
      )}
      <details className="dataset">
        <summary>단면 좌표표 · {cut.samples.length}개 표본</summary>
        <div className="data-scroll">
          <table>
            <thead>
              <tr>
                <th>{cut.name}</th>
                <th>{cut.variable}</th>
                <th>높이 z</th>
              </tr>
            </thead>
            <tbody>
              {cut.samples.map((r) => (
                <tr key={r.position}>
                  <td>{fmt(cut.fixed)}</td>
                  <td>{fmt(r.position)}</td>
                  <td>{r.value === null ? "미정의" : fmt(r.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <h4>같은 격자의 등고선</h4>
    </section>
  );
}
