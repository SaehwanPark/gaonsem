import { matrix, vector } from "../../src/shapes";
import { describe, test, expect, vi } from "vitest";
import { parse, tex, Diagnostic } from "../../src/parser";
import {
  cell,
  changed,
  completed,
  documentFile,
  follow,
  linked,
  loadDocument,
  prepare,
  type Result,
} from "../../src/model";
import { Queue, type Job } from "../../src/queue";
describe("입력과 검증", () => {
  test("UTF-16 위치와 분모 오류", () => {
    try {
      parse("\\frac{1}{");
      expect.fail();
    } catch (e) {
      expect(e).toBeInstanceOf(Diagnostic);
      expect(e).toMatchObject({
        start: 9,
        end: 9,
        message: "분모와 닫는 중괄호가 필요합니다.",
      });
    }
    expect(() => parse("1/2x")).toThrow("어디까지");
    expect(() => parse("1 + x \\unknown{2}")).toThrow();
    expect(() => parse("2+3)")).toThrow();
    expect(() => parse("x/".repeat(80) + "x")).toThrow("64");
  });
  test("부호와 나눗셈 순서 및 정확한 십진수", () => {
    expect(parse("-x^2")).toMatchObject({ op: "neg", args: [{ op: "^" }] });
    expect(parse("x/y/z").args[0].op).toBe("/");
    expect(parse("12345678901234567890.123").value).toBe(
      "12345678901234567890.123",
    );
    expect(parse("1/(2x)").args[1].op).toBe("*");
    expect(parse("(1/2)x").args[0].op).toBe("/");
    expect(tex(parse("ax=b"))).toContain("\\cdot ");
  });
  test.each([
    "\\frac{x^2-4}{x-2}",
    "\\sin(x^2)",
    "-x^{-3}",
    "a_2 b",
    "\\sqrt{2}",
    "\\lambda x",
    "x^T A x",
    "\\ln(1+x)",
  ])("편집 왕복 %s", (input) => {
    const render = tex(parse(input));
    expect(tex(parse(render))).toBe(render);
  });
  test("자료의 분수 좌표와 매개변수는 반올림하지 않고 전달", () => {
    const c = cell("a x", {
      op: "plot",
      vars: ["x"],
      data: "1/3, 1.00\n1/2\t0.2",
      sliders: { a: { min: "0", max: "1", step: "1/3", current: "1/3" } },
    });
    expect(prepare(c).plot).toMatchObject({
      points: [
        ["1/3", "1.00"],
        ["1/2", "0.2"],
      ],
      values: { a: "1/3" },
    });
    c.settings.data = "\t2";
    expect(() => prepare(c)).toThrow("1행 1열");
  });
  test("해석과 연산 설정의 오류를 워커 이전에 구별", () => {
    expect(() => prepare(cell("ax=b", { op: "solve" }))).toThrow("풀 변수");
    expect(() => prepare(cell("x", { assume: "x>0,x=0" }))).toThrow("충돌");
    expect(() => prepare(cell("x", { assume: "x∈ℤ,0<x<1" }))).toThrow("충돌");
    expect(() => prepare(cell("x", { op: "diff", order: 0 }))).toThrow("차수");
    expect(() => prepare(cell("x", { op: "plot", data: "1 0\n2 a" }))).toThrow(
      "2행 2열",
    );
    expect(() => prepare(cell("x", { op: "numeric", digits: 0 }))).toThrow(
      "자릿수",
    );
  });
});
const answer: Result = {
  kind: "expression",
  title: "단순화",
  proof: [],
  rows: [
    {
      id: "r",
      status: "expression",
      answer: "x+1",
      label: "",
      conditions: [{ origin: "domain", source: "x!=1", latex: "x\\ne 1" }],
      values: [{ id: "v", label: "", source: "x+1", latex: "x+1" }],
    },
  ],
};
test("저장, 재계산 전파, 출처 재연결과 잘못된 문서 거부", () => {
  const root = cell("(x^2-1)/(x-1)", { op: "simplify" });
  const doc = completed(documentFile([root]), root.id, answer, "first");
  const child = follow(
    doc.cells[0],
    answer.rows[0],
    answer.rows[0].values[0],
    "substitute",
  );
  doc.cells.push(child);
  expect(loadDocument(JSON.stringify(doc))).toEqual(doc);
  const second = completed(doc, child.id, answer, "second");
  const edit = changed(second, root.id, { source: "x+2" });
  expect(edit.cells.every((c) => c.snapshot?.stale)).toBe(true);
  expect(linked(edit, edit.cells[1])).toBe(false);
  const repeat = completed(edit, root.id, answer, "repeat");
  expect(linked(repeat, repeat.cells[1])).toBe(true);
  const other = completed(edit, root.id, { ...answer, rows: [] }, "other");
  expect(linked(other, other.cells[1])).toBe(false);
  expect(() => loadDocument(JSON.stringify({ ...doc, format: 99 }))).toThrow();
  expect(() =>
    loadDocument(JSON.stringify(documentFile([root, root]))),
  ).toThrow("중복");
  expect(() =>
    loadDocument(JSON.stringify(documentFile([child, root]))),
  ).toThrow("순환");
  expect(() =>
    loadDocument(JSON.stringify({ ...doc, code: "pass" })),
  ).toThrow();
});
test("같은 리비전의 재실행과 지연 응답, 대기 취소 및 시간 초과", () => {
  vi.useFakeTimers();
  const workers: {
    onmessage?: (event: { data: unknown }) => void;
    terminate: () => void;
    postMessage: () => void;
  }[] = [];
  const notify = vi.fn();
  const queue = new Queue(
    notify,
    () => {
      const w = { terminate: vi.fn(), postMessage: vi.fn() };
      workers.push(w);
      return w as unknown as Worker;
    },
    100,
  );
  const job: Job = {
    id: "A",
    cell: "one",
    rev: 1,
    input: prepare(cell("1")),
    root: "",
  };
  queue.push(job);
  queue.push({ ...job, id: "pending", cell: "two" });
  queue.cancel("two");
  queue.cancel("one");
  queue.push({ ...job, id: "B" });
  const done = { ...job, payload: { state: "done", result: answer } };
  workers[0].onmessage?.({ data: done });
  workers[1].onmessage?.({ data: { ...done, id: "B", rev: 2 } });
  expect(notify.mock.lastCall?.[1].state).toBe("running");
  workers[1].onmessage?.({ data: { ...done, id: "B" } });
  expect(notify.mock.lastCall?.[1].state).toBe("done");
  queue.push({ ...job, id: "C" });
  vi.advanceTimersByTime(101);
  expect(notify.mock.lastCall?.[1].state).toBe("timeout");
  expect(workers[1].terminate).toHaveBeenCalled();
  vi.useRealTimers();
});

test("행렬의 안쪽 차원과 슬라이더에 무관한 기호 차원", () => {
  const table = { A: matrix("2", "3"), x: vector("3") };
  expect(() =>
    prepare(cell("x^T A x", { op: "diff", vars: ["x"], table })),
  ).toThrow("차원");
  expect(() =>
    prepare(
      cell("Ax+b", {
        op: "jacobian",
        vars: ["x"],
        table: { ...table, b: vector("3") },
      }),
    ),
  ).toThrow("크기");
  expect(() =>
    prepare(
      cell("Ax+b", {
        op: "jacobian",
        vars: ["x"],
        table: { ...table, b: vector("2") },
      }),
    ),
  ).not.toThrow();
  expect(
    prepare(
      cell("\\|Xw-y\\|_2^2+\\lambda\\|w\\|_2^2", {
        op: "diff",
        vars: ["w"],
        table: { X: matrix("m", "n"), w: vector("n"), y: vector("m") },
      }),
    ).declarations,
  ).toHaveLength(3);
});
test("시각 편집기의 단일 토큰과 행렬 환경도 전체 입력을 소비한다", () => {
  expect(tex(parse("\\frac13+x^2"))).toBe(tex(parse("1/3+x^2")));
  expect(tex(parse("\\sqrt2"))).toBe(tex(parse("\\sqrt{2}")));
  expect(tex(parse("\\frac{x}2"))).toBe(tex(parse("x/2")));
  expect(tex(parse("\\operatorname{sin}(x)"))).toBe(tex(parse("sin(x)")));
  const matrix = tex(parse("[1,2;0,3]"));
  expect(tex(parse(matrix))).toBe(matrix);
  expect(() => parse("\\begin{pmatrix}1&2\\end{matrix}")).toThrow();
});
test("가정의 모순을 십진 반올림 없이 검사한다", () => {
  for (const assume of [
    "x>1/3,x<=1/3",
    "x=0.1,x!=1/10",
    "x>9007199254740993,x<9007199254740992",
    "x∈ℤ,x>-1.4,x<-0.8,x!=-1",
  ]) {
    expect(() => prepare(cell("x", { assume }))).toThrow("가정이 충돌");
  }
  expect(() =>
    prepare(cell("x", { assume: "x>9007199254740992,x<9007199254740993" })),
  ).not.toThrow();
});

describe("함수 이름과 곱셈", () => {
  test.each(["sec", "csc", "cot", "unknown", "\\cot", "\\operatorname{cot}"])(
    "%s 위치에서 중단",
    (name) => {
      expect(() =>
        prepare(cell("x+ " + name + "\\left(x\\right)", { op: "diff" })),
      ).toThrowError(
        expect.objectContaining({
          start: 3,
          end: 3 + name.length,
          message: expect.stringContaining("곱셈"),
        }),
      );
    },
  );
  test.each(["sin()", "sin(x,y)", "\\cos()", "sin([x;y])"])(
    "인수 검사 %s",
    (source) => {
      expect(() => prepare(cell(source))).toThrow();
    },
  );
  test.each([
    ["ax", "*"],
    ["x(y+1)", "*"],
    ["t*a*n*x", "*"],
    ["sin(x)", "sin"],
    ["\\operatorname{sin}(x)", "sin"],
  ])("%s 해석", (source, op) => {
    expect(parse(source).op).toBe(op);
  });
});

test("상수와 동명의 기호는 수식 왕복과 버전 1 복원 뒤에도 구분된다", () => {
  for (const s of ["π", "\\pi", "ℯ", "\\mathrm{e}", "\\exponentialE"])
    expect(parse(tex(parse(s)))).toMatchObject({
      op: "const",
      value: parse(s).value,
    });
  const old = cell("\\pi+\\exponentialE", {
    op: "substitute",
    bindings: "π=1,e=2",
  });
  const doc = loadDocument(
    JSON.stringify({ ...documentFile([old]), format: 1 }),
  );
  expect(doc.format).toBe(3);
  const restored = loadDocument(JSON.stringify(doc));
  expect(prepare(restored.cells[0]).es[0].args.map((e) => e.op)).toEqual([
    "sym",
    "sym",
  ]);
  expect(prepare(cell("sin(π)+ln(ℯ)")).vars).toEqual([]);
});

test("이전 문서의 삼각함수는 재실행 전에 의미를 확인한다", () => {
  const doc = loadDocument(
    JSON.stringify({ ...documentFile([cell("tan(x)")]), format: 1 }),
  );
  expect(() => prepare(loadDocument(JSON.stringify(doc)).cells[0])).toThrow(
    "이전 문서",
  );
  for (const name of ["tan", "asin", "acos", "atan", "sinh", "cosh", "tanh"])
    expect(parse(tex(parse(name + "(x)"))).op).toBe(name);
});

test("반복 적분 경계는 현재 변수나 소거한 변수에 의존할 수 없다", () => {
  const invalid: Record<string, string>[] = [
    { hi0: "y" },
    { lo1: "y" },
    { hi1: "1-x" },
  ];
  for (const options of invalid) {
    expect(() => prepare(cell("1", { op: "multiple", options }))).toThrow(
      "경계",
    );
  }
  expect(
    prepare(cell("1", { op: "multiple", options: { hi0: "1-x" } })).options.hi0,
  ).toMatchObject({ op: "-" });
});

test("선언한 함수의 도함수와 조건은 곱셈으로 보내지 않는다", () => {
  const payload = prepare(
    cell("y′=2y(t)", { op: "ode", options: { boundary: "y(0)=3" } }),
  );
  expect(payload.es[0].args[0].op).toBe("prime");
  expect(payload.boundary[0].args[0].op).toBe("call");
  expect(parse("y(t)").op).toBe("*");
});
test("반복 표 취소는 마지막 확인된 행을 보존하고 늦은 완료를 버린다", () => {
  const worker: {
    onmessage?: (event: { data: unknown }) => void;
    terminate: () => void;
    postMessage: () => void;
  } = { terminate: vi.fn(), postMessage: vi.fn() };
  const notify = vi.fn();
  const queue = new Queue(notify, () => worker as unknown as Worker);
  const job: Job = {
    id: "s",
    cell: "first",
    rev: 1,
    input: prepare(cell("x", { op: "sweep" })),
    root: "",
  };
  queue.push(job);
  worker.onmessage?.({
    data: { ...job, payload: { state: "progress", result: answer } },
  });
  queue.cancel(job.cell);
  worker.onmessage?.({
    data: { ...job, payload: { state: "done", result: answer } },
  });
  expect(notify.mock.lastCall?.[1]).toMatchObject({
    state: "cancelled",
    partial: { title: answer.title },
  });
});
