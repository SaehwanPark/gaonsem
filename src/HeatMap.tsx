import { useEffect, useRef } from "react";
import type { Result } from "./model";
import { SeriesChart } from "./SeriesChart";

const fmt = (v: number) => String(Number(v.toPrecision(7)));
export function HeatMap({
  heat,
  frame,
  choose,
}: {
  heat: NonNullable<Result["heat"]>;
  frame?: number;
  choose: (index: number) => void;
}) {
  const { positions, times, values } = heat;
  const at = Math.min(frame ?? times.length - 1, times.length - 1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const low = Math.min(...values.flat()),
    high = Math.max(...values.flat());
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    values.forEach((record, i) => {
      record.forEach((value, j) => {
        const portion = high === low ? 0.5 : (value - low) / (high - low);
        ctx.fillStyle = "hsl(" + (226 - 216 * portion) + " 74% 49%)";
        ctx.fillRect(j, values.length - 1 - i, 1, 1);
      });
    });
  }, [high, low, values]);
  return (
    <section className="thermal">
      <div className="bar">
        <b>시공간 열지도</b>
        <small>
          온도 {fmt(low)} <span className="scale" /> {fmt(high)}
        </small>
      </div>
      <div className="heat-grid">
        <span>t = {fmt(times[times.length - 1])}</span>
        <div style={{ position: "relative", gridRow: "1 / 3", gridColumn: 2 }}>
          <canvas
            width={positions.length}
            height={times.length}
            ref={canvas}
            aria-label="시간별 막대 온도"
            role="img"
          />
          <div
            className="heat-cursor"
            style={{ bottom: (100 * (at + 0.5)) / times.length + "%" }}
          />
        </div>
        <span style={{ alignSelf: "end" }}>t = 0</span>
        <div className="bar" style={{ gridColumn: 2 }}>
          <small>x = 0</small>
          <small>x = {fmt(positions[positions.length - 1])}</small>
        </div>
      </div>
      <label>
        시간 t = {fmt(times[at])}
        <input
          type="range"
          aria-label="열지도 시간"
          min={0}
          max={times.length - 1}
          value={at}
          onChange={(e) => choose(Number(e.target.value))}
        />
      </label>
      <SeriesChart
        chart={{
          labels: ["위치 x", "온도"],
          rows: positions.map((x, j) => [x, values[at][j]]),
        }}
      />
    </section>
  );
}
