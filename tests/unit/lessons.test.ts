import { expect, test } from "vitest";
import { lessons, openLesson } from "../../src/examples";
import { changed, loadDocument, prepare, linked } from "../../src/model";
import { plan } from "../../src/recalculation";

test.each(lessons)(
  "$title 문서는 저장 당시 결과와 선행 셀 연결을 그대로 연다",
  ({ key }) => {
    const doc = openLesson(key);
    expect(
      doc.cells.some((c) => c.kind === "text" && c.source.length > 0),
    ).toBe(true);
    expect(plan(doc, true)).toEqual([]);
    for (const c of doc.cells.filter((c) => c.kind === "math")) {
      expect(c.snapshot?.stale).toBe(false);
      expect(linked(doc, c)).toBe(true);
      expect(() => prepare(c, doc)).not.toThrow();
    }
    expect(loadDocument(JSON.stringify(doc))).toEqual(doc);
    doc.cells[0].source = "편집한 설명";
    expect(openLesson(key).cells[0].source).not.toBe(doc.cells[0].source);
  },
);
test("예산선과 수요만 가격 정의에 의존하고 자기 가격탄력성 식은 기호로 남는다", () => {
  const doc = openLesson("demand");
  const next = changed(doc, "demand-3", { source: "price(t)=4" });
  expect(plan(next, true)).toEqual([
    "demand-3",
    "demand-6",
    "demand-7",
    "demand-10",
  ]);
  expect(next.cells[7].snapshot?.result.rows[1].answer).toBe("-1");
});
test("감쇠진동의 두 초기 조건에서 같은 함수를 참조하며 이름이 바뀌면 대체를 중단한다", () => {
  const doc = openLesson("oscillator");
  const next = changed(doc, "oscillator-2", { source: "start(t)=2" });
  expect(plan(next, true)).toEqual([
    "oscillator-2",
    "oscillator-3",
    "oscillator-5",
  ]);
  for (const index of [2, 4])
    expect(() => prepare(next.cells[index], next)).toThrow(
      /정의가 삭제|이름이 변경/,
    );
});

test("등고선의 좌표에만 쓰는 함수도 추적하고 잘못된 호출은 좌표 칸에 표시한다", () => {
  const doc = changed(openLesson("demand"), "demand-10", { source: "x*y=1" });
  const graph = doc.cells[9];
  expect(graph.uses?.map((u) => u.name)).toEqual(["income", "price"]);
  expect(() => prepare(graph, doc)).not.toThrow();
  const removed = changed(doc, "demand-3", { source: "cost(t)=4" });
  expect(() => prepare(removed.cells[9], removed)).toThrow(
    expect.objectContaining({ field: "marker" }),
  );
});
