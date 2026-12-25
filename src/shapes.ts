import { Diagnostic, parse, type Expr } from "./parser";
import { z } from "zod";
export const declaration = z.strictObject({
  kind: z.enum(["scalar", "vector", "matrix"]),
  rows: z.string().max(32),
  cols: z.string().max(32),
  symmetric: z.boolean(),
  invertible: z.boolean().optional(),
  pd: z.boolean().optional(),
  psd: z.boolean().optional(),
  fullColRank: z.boolean().optional(),
  value: z.string().max(4096),
});
export type Declaration = z.infer<typeof declaration>;
export type Table = Record<string, Declaration>;
export function matrix(
  rows: string,
  cols: string,
  value = "",
  symmetric = false,
): Declaration {
  return { kind: "matrix", rows, cols, symmetric, value };
}
export function vector(rows: string, value = ""): Declaration {
  return { ...matrix(rows, "1", value), kind: "vector" };
}
export const scalar: Declaration = { ...matrix("1", "1"), kind: "scalar" };
type Size = [string, string] | null;
function fail(message: string, e?: Expr): never {
  throw new Diagnostic(
    message,
    e?.start ?? 0,
    e?.end ?? 1,
    e ? "source" : "shape",
  );
}
function infer(e: Expr, table: Table): Size {
  const args = e.args.map((child) => infer(child, table));
  const [a, b] = args;
  switch (e.op) {
    case "num":
    case "const":
    case "invoke":
      return null;
    case "hold":
      return a;
    case "sum":
    case "prod":
    case "int":
    case "diff_inert":
    case "limit":
    case "subs":
      return a;
    case "piecewise": {
      let shape: Size = null;
      for (let k = 0; k < args.length; k += 2) {
        const branch = args[k];
        if (k > 0 && (branch?.[0] !== shape?.[0] || branch?.[1] !== shape?.[1]))
          fail("조건부 식의 분기 차원이 일치해야 합니다.", e);
        shape = branch;
      }
      return shape;
    }
    case "sym": {
      const d = table[e.value];
      return !d || d.kind === "scalar" ? null : [d.rows, d.cols];
    }
    case "eye": {
      if (a) fail("단위행렬의 크기는 스칼라 정수 또는 차원 기호입니다.", e);
      const dim =
        e.args[0].op === "num" || e.args[0].op === "sym" ? e.args[0].value : "n";
      return [dim, dim];
    }
    case "tr":
    case "det":
    case "logdet":
      if (!a || a[0] !== a[1])
        fail(
          e.op + " 연산은 정방행렬이 필요합니다. 현재 크기 " +
            (a?.join("×") ?? "스칼라"),
          e,
        );
      return null;
    case "inv":
      if (!a || a[0] !== a[1])
        fail(
          "역행렬은 정방행렬이 필요합니다. 현재 크기 " +
            (a?.join("×") ?? "스칼라"),
          e,
        );
      return a;
    case "diag":
      if (!a) fail("diag에 벡터 또는 행렬 크기를 지정하세요.", e);
      if (a[1] === "1") return [a[0], a[0]];
      if (a[0] === a[1]) return [a[0], "1"];
      fail("diag는 열벡터 또는 정방행렬에 적용합니다.", e);
      break;
    case "hadamard":
      if (!a || !b || a[0] !== b[0] || a[1] !== b[1])
        fail(
          "성분별 곱(hadamard)은 두 행렬의 크기가 같아야 합니다. " +
            (a?.join("×") ?? "스칼라") +
            " 및 " +
            (b?.join("×") ?? "스칼라"),
          e,
        );
      return a;
    case "^":
      if (a && e.args[1].op === "neg" && e.args[1].args[0].op === "num" && e.args[1].args[0].value === "1") {
        if (a[0] !== a[1])
          fail("역행렬은 정방행렬이 필요합니다.", e);
        return a;
      }
      if (a || b) fail("이 연산은 스칼라에서 지원합니다.", e);
      return null;
    case "matrix":
      if (args.some(Boolean)) fail("행렬 성분은 스칼라여야 합니다.", e);
      return [String(args.length / Number(e.value)), e.value];
    case "neg":
      return a;
    case "transpose":
      if (!a) fail("전치할 기호의 크기를 지정하세요.", e);
      return [a[1], a[0]];
    case "norm":
      if (!a) fail("노름 안의 벡터 또는 행렬 크기를 지정하세요.", e);
      if (e.value === "2" && a[0] !== "1" && a[1] !== "1")
        fail("행렬에는 프로베니우스 노름 F를 지정하세요.", e);
      return null;
    case "+":
    case "-":
      if (a?.[0] !== b?.[0] || a?.[1] !== b?.[1])
        fail(
          "덧셈과 뺄셈의 크기를 맞추세요. " +
            (a?.join("×") ?? "스칼라") +
            " 및 " +
            (b?.join("×") ?? "스칼라"),
          e,
        );
      return a;
    case "*":
      if (!a || !b) return a ?? b;
      if (a[1] !== b[0])
        fail(
          "곱의 안쪽 차원이 다릅니다. " +
            a[1] +
            "열과 " +
            b[0] +
            "행을 맞추세요.",
          e,
        );
      return [a[0], b[1]];
    case "/":
      if (b) fail("분모는 스칼라여야 합니다.", e.args[1]);
      return a;
    default:
      if (a || b) fail("이 연산은 스칼라에서 지원합니다.", e);
      return null;
  }
}
export function shapes(expressions: Expr[], table: Table) {
  const declarations = [];
  const sizes = new Map<string, string>();
  for (const [key, d] of Object.entries(table)) {
    if (!/^[a-zA-Z]+(?:_[a-zA-Z0-9]+)?$/.test(key)) fail("기호 이름을 확인하세요.");
    if (d.kind === "vector" && d.cols !== "1")
      fail("벡터는 열벡터로 지정하세요.");
    if (d.kind === "matrix" && d.symmetric && d.rows !== d.cols)
      fail("대칭행렬은 정사각행렬이어야 합니다.");
    for (const n of [d.rows, d.cols])
      if (!/^(?:[1-9]\d{0,3}|[a-zA-Z])$/.test(n))
        fail("차원은 양의 정수 또는 문자 한 개로 지정하세요.");
    const value = d.value.trim() ? parse(d.value, "shape") : null;
    if (value) {
      const actual = infer(value, {});
      if (d.kind === "scalar" ? !!actual : !actual)
        fail(key + " 값의 종류를 확인하세요.");
      if (actual) {
        for (const [size, n] of [
          [d.rows, actual[0]],
          [d.cols, actual[1]],
        ]) {
          if ((sizes.get(size) ?? (/^\d+$/.test(size) ? size : n)) !== n)
            fail(key + "의 크기와 입력한 행렬이 일치하지 않습니다.");
          sizes.set(size, n);
        }
      }
    }
    declarations.push({ key, ...d, value });
  }
  expressions.forEach((e) => {
    infer(e, table);
  });
  return declarations;
}
