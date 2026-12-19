import { test, expect } from "vitest";
import { project, section, resetCamera } from "../../src/mesh";
import type { FieldPlot } from "../../src/model";

const coordinates = Array.from({ length: 9 }, (_, k) => k / 2 - 2);
const field: FieldPlot = {
  axes: ["x", "y"],
  n: 8,
  range: [-2, 2, -2, 2],
  markers: [],
  layers: [],
  region: [],
  blocked: [],
  heights: coordinates.map((v) => coordinates.map((u) => u * u + v * v)),
};
test("저장한 시점과 단면은 같은 표본을 공유하고 끊어진 사각형을 그리지 않는다", () => {
  const view = { ...resetCamera, position: 0.75 };
  expect(section(field, view).chart.rows).toEqual(
    coordinates.map((y) => [y, 1 + y * y]),
  );
  expect(project(field, view).faces.length).toBe(128);
  const masked = { ...field, blocked: [29, 30] };
  expect(project(masked, view).faces).toHaveLength(124);
  expect(section(masked, view).chart.breaks).toEqual([4]);
});

test("유한한 양끝 높이의 차가 범위를 넘더라도 투영 좌표와 색은 유효하다", () => {
  const wide = {
    ...field,
    heights: coordinates.map((y) =>
      coordinates.map(() => (y / 2) * Number.MAX_VALUE),
    ),
  };
  const projected = project(wide, resetCamera);
  expect(projected.low).toBe(-Number.MAX_VALUE);
  expect(projected.high).toBe(Number.MAX_VALUE);
  expect(
    projected.faces.every(
      (face) => !/NaN|Infinity/.test(face.path + face.fill),
    ),
  ).toBe(true);
});
