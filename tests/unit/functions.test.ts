import { test, expect } from "vitest";
import {
  cell,
  documentFile,
  prepare,
  completed,
  changed,
  loadDocument,
  type Doc,
} from "../../src/model";
import { tex } from "../../src/parser";
function runDefinition(doc: Doc, i: number) {
  const c = doc.cells[i],
    r = prepare(c, doc).localResult;
  if (!r) throw Error();
  return completed(doc, c.id, r, "definition" + i);
}
const define = (s: string) => cell(s, { op: "define" });
test("동시 치환, 외부 기호의 범위와 과거의 암묵적 곱셈", () => {
  const d = define("g(x,y)=x-y"),
    outer = define("cost(x)=g(x,a)"),
    use = cell("g(y,x)"),
    nested = cell("cost(a+1)");
  let doc = documentFile([d, outer, use, nested]);
  doc = runDefinition(runDefinition(doc, 0), 1);
  expect(tex(prepare(doc.cells[2], doc).es[0])).toContain("y-x");
  expect(prepare(doc.cells[3], doc).vars).toEqual(["a"]);
  expect(prepare(cell("f(3)")).es[0].op).toBe("*");
  expect(loadDocument(JSON.stringify(doc)).cells[3].uses?.[0].cell).toBe(
    outer.id,
  );
});
test("인수 수와 내장 이름 충돌 및 순환 진단", () => {
  const f = define("f(x)=x^2+1"),
    use = cell("f(1,2)");
  const doc = runDefinition(documentFile([f, use]), 0);
  expect(() => prepare(doc.cells[1], doc)).toThrow(/인수/);
  expect(() => prepare(define("sin(x)=x"))).toThrow(/내장/);
  expect(() => prepare(define("f(x)=f(x)"))).toThrow(/순환/);
  const cycle = documentFile([define("f(x)=g(x)"), define("g(x)=f(x)")]);
  expect(() => prepare(cycle.cells[1], cycle)).toThrow(/순환/);
});
test("삭제되거나 수정한 함수는 암묵적 곱으로 되돌리지 않는다", () => {
  const f = define("f(x)=1/x");
  const doc = runDefinition(documentFile([f, cell("f(0)"), cell("z")]), 0);
  const next = changed(doc, f.id, { source: "f(x)=x+1" });
  expect(next.cells[1].rev).toBe(doc.cells[1].rev + 1);
  expect(next.cells[2].rev).toBe(doc.cells[2].rev);
  expect(() => prepare(next.cells[1], next)).toThrow(/먼저 실행/);
  next.cells.shift();
  expect(() => prepare(next.cells[0], next)).toThrow(/삭제/);
});
test("정의 삭제 후 다른 정의 본문에서도 호출을 곱셈으로 바꾸지 않는다", () => {
  const first = define("f(x)=x+1"),
    second = define("g(x)=f(x)");
  const doc = runDefinition(runDefinition(documentFile([first, second]), 0), 1);
  const next = changed(doc, first.id, {});
  next.cells.shift();
  expect(() => prepare(next.cells[0], next)).toThrow(/삭제/);
});
test("뒤에서 정의한 함수는 앞선 본문의 암묵적 곱셈을 바꾸지 않는다", () => {
  const doc = runDefinition(
    documentFile([define("f(x)=a(x+1)"), define("a(t)=t^2"), cell("f(3)")]),
    0,
  );
  expect(doc.cells[0].uses).toBeUndefined();
  const ready = runDefinition(doc, 1);
  const loaded = loadDocument(JSON.stringify(ready));
  const result = prepare(loaded.cells[2], loaded);
  expect(result.vars).toEqual(["a"]);
  expect(result.es[0].op).toBe("*");
});
test("거절한 내장 이름·중복 선언은 기존 호출의 대상을 바꾸지 않는다", () => {
  const first = define("f(x)=x+1");
  const doc = runDefinition(
    documentFile([
      first,
      define("f(x)=x-1"),
      define("sin(x)=x"),
      cell("f(3)+sin(0)"),
    ]),
    0,
  );
  expect(() => prepare(doc.cells[1], doc)).toThrow(/이미 정의/);
  expect(() => prepare(doc.cells[2], doc)).toThrow(/내장/);
  expect(doc.cells[3].uses).toEqual([{ name: "f", cell: first.id }]);
  const result = prepare(doc.cells[3], doc);
  expect(result.es[0].args[1].op).toBe("sin");
});
