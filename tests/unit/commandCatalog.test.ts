import { describe, expect, test } from "vitest";
import {
  commandCatalog,
  featuredCommands,
  groupCommandsByCategory,
  searchCommands,
  suggestCommands,
} from "../../src/commandCatalog";
import { commands, type Op } from "../../src/model";
import { names, parse } from "../../src/parser";
import { matrix, vector } from "../../src/shapes";

const allOps = Object.keys(commands) as Op[];

describe("명령어 카탈로그 계약", () => {
  test("모든 명령에 예시와 검색 키워드가 존재하고 누락·중복이 없다", () => {
    expect(Object.keys(commandCatalog).sort()).toEqual([...allOps].sort());
    for (const op of allOps) {
      const meta = commandCatalog[op];
      expect(meta.example.trim().length).toBeGreaterThan(0);
      expect(meta.keywords.length).toBeGreaterThan(0);
    }
    expect(featuredCommands.length).toBe(10);
    expect(new Set(featuredCommands).size).toBe(featuredCommands.length);
  });

  test("분야별 그룹이 전체 명령어를 중복과 누락 없이 덮는다", () => {
    const grouped = groupCommandsByCategory();
    const flattened = grouped.flatMap((g) => g.ops);
    expect(flattened.length).toBe(allOps.length);
    expect(new Set(flattened).size).toBe(allOps.length);
    expect(flattened.sort()).toEqual([...allOps].sort());
  });
});

describe("명령어 랭킹 검색", () => {
  test("/op 검색은 정확한 키를 첫 번째에 반환한다", () => {
    expect(searchCommands("/solve")[0]).toBe("solve");
    expect(searchCommands("/diff")[0]).toBe("diff");
    expect(searchCommands("/d").slice(0, 3)).toContain("diff");
    expect(searchCommands("/unknown_xyz")).toEqual([]);
  });

  test.each([
    ["도함수", "diff"],
    ["기울기", "gradient"],
    ["fft", "dft"],
    ["bode", "control"],
    ["부분분수", "transform"],
    ["정확히계산", "exact"],
    ["평균", "stats"],
  ])("동의어 및 공백 무시 검색: %s → %s", (query, expected) => {
    const hits = searchCommands(query);
    expect(hits).toContain(expected);
  });

  test("빈 검색어는 기본 노출 연산을 앞쪽에 둔다", () => {
    const hits = searchCommands("");
    expect(hits.slice(0, featuredCommands.length)).toEqual(featuredCommands);
    expect(hits.length).toBe(allOps.length);
  });
});

describe("입력 형태 기반 추천 연산", () => {
  function suggest(
    source: string,
    op: Op = "exact",
    table: Record<string, ReturnType<typeof matrix>> = {},
  ) {
    let exprs = [] as ReturnType<typeof parse>[];
    let vars: string[] = [];
    try {
      exprs = [parse(source)];
      vars = names(exprs);
    } catch {
      /* Raw table or incomplete expression */
    }
    return suggestCommands({ source, op, exprs, vars, table });
  }

  test.each([
    ["", "empty", []],
    ["1/2+1/3", "numeric", ["exact", "numeric", "simplify", "factor"]],
    ["x^2-1", "univar", ["simplify", "factor", "diff", "plot"]],
    ["x^2+y^2", "multivar", ["diff", "gradient", "minimize", "contour"]],
    ["x^2=4", "equation", ["solve", "plot", "root", "verify"]],
    ["a x = b", "equation", ["solve", "implicit", "reduce", "root"]],
    ["x^2<4", "inequality", ["inequality", "reduce", "plot"]],
    ["x+y<=1", "inequality", ["inequality", "reduce", "contour"]],
    ["[1,2;3,4]", "matrixLiteral", ["matrix", "eigen", "decompose", "svd"]],
    ["x,y\n1,2\n3,4", "data", ["data"]],
  ] as const)("입력 '%s' → %s", (source, kind, ops) => {
    expect(suggest(source)).toEqual({ kind, ops });
  });

  test("선언된 벡터·행렬 기호가 있으면 행렬 미분 연산을 추천한다", () => {
    expect(
      suggest("x^T A x", "exact", {
        x: vector("n"),
        A: matrix("n", "n"),
      }),
    ).toEqual({
      kind: "matrixDeclared",
      ops: ["gradient", "jacobian", "hessian", "differential"],
    });
  });

  test("CSV·함수 정의 모드에서는 전환 추천 칩을 숨긴다", () => {
    expect(suggestCommands({ source: "x,y\n1,2", op: "data" })).toEqual({
      kind: "data",
      ops: [],
    });
    expect(suggestCommands({ source: "f(x)=x^2", op: "define" })).toEqual({
      kind: "define",
      ops: [],
    });
  });
});
