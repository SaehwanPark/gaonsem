import { fraction } from "./scale";
import type { Camera, FieldPlot } from "./model";

export const resetCamera: Camera = {
  angle: 38,
  tilt: 32,
  zoom: 1,
  axis: "x",
  position: 0.5,
};
export function section(field: FieldPlot, camera: Camera) {
  const {
    n,
    axes,
    range: [a, b, c, d],
    blocked,
    heights,
  } = field;
  const k = Math.round(camera.position * n),
    x = camera.axis === "x";
  const fixed = x ? a + ((b - a) * k) / n : c + ((d - c) * k) / n;
  const breaks: number[] = [],
    rows: number[][] = [];
  const omitted = new Set(blocked);
  let gap = false;
  const samples = Array.from({ length: n + 1 }, (_, j) => {
    const value = x ? heights[j][k] : heights[k][j];
    const position = x ? c + ((d - c) * j) / n : a + ((b - a) * j) / n;
    if (value === null) gap = true;
    else {
      const excluded = [k - 1, k]
        .filter((i) => i >= 0 && i < n)
        .every((i) => omitted.has(x ? (j - 1) * n + i : i * n + j - 1));
      if (rows.length && (gap || excluded)) breaks.push(rows.length);
      rows.push([position, value]);
      gap = false;
    }
    return { position, value };
  });
  const variable = axes[x ? 1 : 0];
  return {
    fixed,
    name: axes[x ? 0 : 1],
    variable,
    samples,
    chart: { labels: [variable, "높이 z"], rows, breaks },
  };
}
export const heightColor = (level: number) =>
  "hsl(" +
  (223 - level * 197).toFixed(1) +
  ",68%," +
  (43 + level * 12).toFixed(1) +
  "%)";

type Vertex = { screen: string; depth: number; h: number };
export function project(field: FieldPlot, view: Camera) {
  const { n, heights, blocked } = field;
  const numbers = heights.flat().filter((z): z is number => z !== null);
  const low = numbers.length ? Math.min(...numbers) : 0,
    high = numbers.length ? Math.max(...numbers) : 0;
  const scale = 143 * view.zoom;
  const angle = (view.angle * Math.PI) / 180,
    tilt = (view.tilt * Math.PI) / 180;
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  function vertex(i: number, j: number, h: number): Vertex {
    const u = (2 * i) / n - 1,
      v = (2 * j) / n - 1,
      z = 1.22 * (h - 0.5);
    const horizontal = u * cos - v * sin,
      depth = u * sin + v * cos;
    const sx = 320 + scale * horizontal,
      sy = 214 + scale * (depth * Math.sin(tilt) - z * Math.cos(tilt));
    return {
      screen: sx.toFixed(2) + "," + sy.toFixed(2),
      depth: depth * Math.cos(tilt) + z * Math.sin(tilt),
      h,
    };
  }
  const vertices = heights.map((row, j) =>
    row.map((z, i) =>
      z === null ? undefined : vertex(i, j, fraction(z, low, high)),
    ),
  );
  const faces: { depth: number; path: string; fill: string }[] = [];
  function face(a?: Vertex, b?: Vertex, c?: Vertex) {
    if (!a || !b || !c) return;
    const level = (a.h + b.h + c.h) / 3;
    const fill = heightColor(level);
    faces.push({
      depth: a.depth + b.depth + c.depth,
      path: "M" + a.screen + "L" + b.screen + "L" + c.screen + "Z",
      fill,
    });
  }
  const masked = new Set(blocked);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (masked.has(j * n + i)) continue;
      const a = vertices[j][i],
        b = vertices[j][i + 1],
        c = vertices[j + 1][i + 1],
        d = vertices[j + 1][i];
      face(a, b, c);
      face(a, c, d);
    }
  faces.sort((a, b) => a.depth - b.depth);
  const edge = (i: number, j: number, h = 0) => vertex(i, j, h).screen;
  const plane = Array.from(
    { length: 5 },
    (_, i) =>
      "M" +
      edge((n * i) / 4, 0) +
      "L" +
      edge((n * i) / 4, n) +
      "M" +
      edge(0, (n * i) / 4) +
      "L" +
      edge(n, (n * i) / 4),
  ).join("");
  const nearX = sin > 0 ? n : 0,
    nearY = cos > 0 ? n : 0;
  const frame =
    "M" +
    edge(n - nearX, nearY) +
    "L" +
    edge(nearX, nearY) +
    "L" +
    edge(nearX, n - nearY) +
    "M" +
    edge(n - nearX, nearY) +
    "L" +
    edge(n - nearX, nearY, 1.05);
  const labels = [
    edge(n * 0.5, nearY === n ? n * 1.13 : -n * 0.13),
    edge(nearX === n ? n * 1.13 : -n * 0.13, n * 0.5),
    edge(n - nearX, nearY, 1.16),
  ];
  return { low, high, faces, plane, frame, labels };
}
