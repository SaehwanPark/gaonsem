import { test, expect } from "vitest";
import { readTable, dataResult } from "../../src/dataset";
import {
  cell,
  documentFile,
  completed,
  follow,
  loadDocument,
  changed,
  prepare,
} from "../../src/model";
import { markdown } from "../../src/export";
test("인용 CSV와 탭 자료를 원문 그대로 보존하고 수치만 선택한다", () => {
  const text = 'x,y,note\r\n9007199254740993,0,"a,b"\r\n2.0000,,"=f(1)"';
  expect(readTable(text).types).toEqual(["수치", "수치", "텍스트"]);
  expect(readTable("x\ty\n1\t2").records).toEqual([["1", "2"]]);
  const result = dataResult(text);
  expect(result.rows[0].sample).toEqual({
    columns: ["x", "y"],
    used: [1],
    excluded: [2],
  });
  expect(result.rows[1].values[0].source).toBe("[9007199254740993;2.0000]");
  expect(result.rows[2].values[0].source).toBe("[0]");
  expect(() => dataResult(text, "2")).toThrow(/수치 열/);
  expect(() => readTable("x,x\n1,2")).toThrow(/1행 2열/);
  expect(() => readTable("x,y\n1")).toThrow(/2행 2열/);
  expect(() => readTable("가".repeat(6000))).toThrow(/16 KiB/);
});
test("문서 복원과 표 수정 시 연결된 결과만 무효화", () => {
  const c = cell("x,y\n1,2\n2,4\n3,6", { op: "data" });
  const result = prepare(c).tableResult;
  if (!result) throw Error();
  const doc = completed(documentFile([c]), c.id, result, "r");
  const parent = doc.cells[0];
  const r = result.rows[2];
  const child = follow(parent, r, r.values[0], "matrix");
  expect(child.approx).toBe(true);
  expect(child.source).toBe("[2;4;6]");
  expect(result.plane?.points).toEqual([
    [1, 2],
    [2, 4],
    [3, 6],
  ]);
  const other = cell("1");
  doc.cells.push(child, other);
  const restored = loadDocument(JSON.stringify(doc));
  expect(markdown(restored.cells[0])).toContain("    1,2");
  expect(markdown(restored.cells[1])).toContain("열 y");
  const edited = changed(restored, c.id, { source: "x,y\n1,5" });
  expect(edited.cells[1].rev).toBeGreaterThan(child.rev);
  expect(edited.cells[2].rev).toBe(other.rev);
});
