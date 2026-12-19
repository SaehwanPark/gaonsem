import { test, expect, vi } from "vitest";
import {
  cell,
  documentFile,
  completed,
  changed,
  follow,
  loadDocument,
  type Result,
} from "../../src/model";
import { plan } from "../../src/recalculation";
import { Notebook } from "../../src/notebook";
import type { Job } from "../../src/queue";

function solution(xs: string[]): Result {
  return {
    kind: "solution",
    title: "해",
    proof: [],
    rows: xs.map((source, i) => ({
      id: "r" + i,
      answer: source,
      label: "해",
      conditions: [],
      status: "complete",
      values: [{ id: "v", source, latex: source, label: "x" }],
    })),
  };
}
test("사라진 분기의 같은 위치에 다른 해가 와도 자동 재연결하지 않는다", () => {
  const parent = cell("x^2=1", { op: "solve" });
  const result = solution(["-1", "1"]);
  const doc = completed(documentFile([parent]), parent.id, result, "a");
  doc.cells.push(
    follow(doc.cells[0], result.rows[0], result.rows[0].values[0], "exact"),
  );
  const edited = changed(doc, parent.id, { source: "x=1" });
  const next = completed(edited, parent.id, solution(["1"]), "b");
  expect(next.cells[1].missing).toBe(true);
  expect(next.cells[1].source).toBe("-1");
  next.cells[0].ref = {
    cell: next.cells[1].id,
    result: "r",
    branch: "r0",
    value: "v",
  };
  expect(() => plan(next, false)).toThrow(/순환/);
});
test("일괄 취소 뒤 도착한 응답을 버리고 문서를 열 때 자동 실행하지 않는다", async () => {
  const requests: Job[] = [];
  const workers: { onmessage?: (e: { data: unknown }) => void }[] = [];
  class FakeWorker {
    onmessage?: (e: { data: unknown }) => void;
    constructor() {
      workers.push(this);
    }
    terminate() {}
    postMessage(j: Job) {
      requests.push(j);
    }
  }
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("document", { baseURI: "https://example.test/" });
  try {
    const book = new Notebook();
    book.load(documentFile([cell("1"), cell("2")]));
    expect(requests).toHaveLength(0);
    book.recalculate(false);
    expect(requests).toHaveLength(1);
    book.edit(book.read().doc.cells[0], { visual: true });
    expect(book.read().batch?.state).toBe("running");
    expect(requests).toHaveLength(1);
    book.stopBatch();
    book.recalculate(false);
    workers[0].onmessage?.({
      data: {
        ...requests[0],
        payload: { state: "done", result: solution(["1"]) },
      },
    });
    await Promise.resolve();
    expect(book.read().batch?.count).toBe(0);
    expect(book.read().doc.cells[0].snapshot).toBeUndefined();
    workers[1].onmessage?.({
      data: {
        ...requests[1],
        payload: { state: "done", result: solution(["1"]) },
      },
    });
    await Promise.resolve();
    expect(book.read().batch?.count).toBe(1);
    expect(requests[2].cell).toBe(book.read().doc.cells[1].id);
    book.stopBatch();
  } finally {
    vi.unstubAllGlobals();
  }
});
test("단일 식도 적용 조건이 바뀌면 이전 선택을 유지하고 다시 묻는다", () => {
  const root = cell("sqrt(x^2)", { op: "simplify" });
  const first: Result = {
    kind: "expression",
    title: "단순화 결과",
    proof: [],
    rows: [
      {
        id: "r0",
        answer: "|x|",
        label: "",
        conditions: [],
        status: "expression",
        values: [{ id: "v0", source: "abs(x)", latex: "|x|", label: "" }],
      },
    ],
  };
  const saved = completed(documentFile([root]), root.id, first, "initial");
  saved.cells.push(
    follow(saved.cells[0], first.rows[0], first.rows[0].values[0], "diff"),
  );
  const revised = changed(saved, root.id, {
    settings: { ...root.settings, assume: "x>0" },
  });
  const next = completed(
    revised,
    root.id,
    {
      ...first,
      rows: [
        {
          ...first.rows[0],
          answer: "x",
          values: [{ id: "v0", source: "x", latex: "x", label: "" }],
          conditions: [{ source: "x>0", latex: "x>0", origin: "assumption" }],
        },
      ],
    },
    "positive",
  );
  expect(next.cells[1].missing).toBe(true);
  expect(next.cells[1].source).toBe("abs(x)");
});

test("셀 수가 한도에 이른 문서는 일괄 계산 후에도 저장 가능한 상태를 지킨다", () => {
  const book = new Notebook();
  const doc = documentFile(
    Array.from({ length: 200 }, () => cell("설명", {}, "text")),
  );
  book.load(doc);
  book.recalculate(false);
  const original = book.read();
  expect(book.add(cell("1"))).toBe(false);
  expect(book.read()).toBe(original);
  expect(loadDocument(JSON.stringify(original.doc))).toEqual(doc);
  expect(() =>
    loadDocument(JSON.stringify({ ...doc, cells: [...doc.cells, cell()] })),
  ).toThrow(/200/);
});
