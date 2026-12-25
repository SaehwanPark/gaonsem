import { describe, expect, it } from "vitest";
import { cell, documentFile, follow, loadDocument, prepare } from "../../src/model";
import { Diagnostic, names, parse, tex } from "../../src/parser";
import { shapes } from "../../src/shapes";

describe("P0-1 composable and inert symbolic expressions", () => {
  it("parses symbolic subscripts and keeps bound indices out of free names", () => {
    const expr = parse(String.raw`\sum_{i=1}^{n}(x_i + \theta)`);
    expect(expr.op).toBe("sum");
    expect(names([expr])).toEqual(["x_i", "theta", "n"]);
    expect(tex(expr)).toContain(String.raw`\sum_{i=1}^{n}`);

    const prod = parse(String.raw`\prod_{k=1}^{m}(a_k)`);
    expect(prod.op).toBe("prod");
    expect(names([prod])).toEqual(["a_k", "m"]);

    const held = parse(String.raw`\operatorname{Hold}(2+3)`);
    expect(held.op).toBe("hold");
    expect(tex(held)).toBe(String.raw`\operatorname{Hold}\left(2+3\right)`);

    const integ = parse(String.raw`\int_{0}^{a} x^2 dx`);
    expect(integ.op).toBe("int");
    expect(names([integ])).toEqual(["a"]);

    const pw = parse(String.raw`\operatorname{piecewise}(x, x>=0, -x)`);
    expect(pw.op).toBe("piecewise");
    expect(tex(pw)).toContain(String.raw`\begin{cases}`);
  });

  it("supports abstract undefined functions with semicolon args and preserves unknown-call errors", () => {
    expect(() => parse("det(A)")).toThrow(Diagnostic);

    const def = cell("f(x; \\theta)", { op: "define" });
    const use = cell(String.raw`\sum_{i=1}^{n} \ln(f(x_i; \theta))`, {
      op: "diff",
      vars: ["theta"],
    });
    const doc = documentFile([def, use]);

    const defReq = prepare(def, doc);
    expect(defReq.localResult?.title).toBe("기호 함수 선언");
    def.snapshot = {
      id: "rdef",
      version: "test",
      stale: false,
      result: defReq.localResult!,
    };

    const useReq = prepare(use, doc);
    expect(useReq.es[0].op).toBe("sum");
    expect(useReq.es[0].args[0].args[0].op).toBe("invoke");
    expect(useReq.es[0].args[0].args[0].value).toBe("f");
  });

  it("preserves abstract function calls across save/load and follow()", () => {
    const def = cell("f(x, t)", { op: "define" });
    def.snapshot = {
      id: "r0",
      version: "test",
      stale: false,
      result: {
        kind: "expression",
        title: "기호 함수 선언",
        proof: [],
        rows: [
          {
            id: "definition",
            status: "expression",
            label: "f",
            answer: "f(x,t)",
            conditions: [],
            values: [],
          },
        ],
      },
    };
    const use = cell(String.raw`\sum_{i=1}^{n} \ln(f(x_i, t))`, {
      op: "diff",
      vars: ["t"],
    });
    use.uses = [{ name: "f", cell: def.id }];
    use.snapshot = {
      id: "r1",
      version: "test",
      stale: false,
      result: {
        kind: "expression",
        title: "도함수",
        proof: [],
        rows: [
          {
            id: "r0",
            status: "expression",
            label: "기호 식",
            answer: String.raw`\sum_{i=1}^{n}\frac{\partial_t f(x_i,t)}{f(x_i,t)}`,
            conditions: [
              { origin: "domain", latex: "f(x_i,t)>0", source: "f(x_i,t)>0" },
            ],
            values: [
              {
                id: "v0",
                label: "",
                latex: String.raw`\sum_{i=1}^{n}\frac{\partial_t f(x_i,t)}{f(x_i,t)}`,
                source: String.raw`\sum_{i=1}^{n}(((f(x_i,t))^(-1)*\operatorname{Diff}(f(x_i,t),t)))`,
              },
            ],
          },
        ],
      },
    };
    const doc = documentFile([def, use]);
    const reloaded = loadDocument(JSON.stringify(doc));
    expect(reloaded.cells[1].uses).toEqual([{ name: "f", cell: def.id }]);

    const child = follow(
      reloaded.cells[1],
      reloaded.cells[1].snapshot!.result.rows[0],
      reloaded.cells[1].snapshot!.result.rows[0].values[0],
      "substitute",
    );
    expect(child.uses).toEqual([{ name: "f", cell: def.id }]);
    expect(child.inherited[0].source).toBe("f(x_i,t)>0");
  });

  it("allows symbolic subscripted keys in shapes()", () => {
    const expr = parse(String.raw`\sum_{i=1}^{n}(x_i)`);
    const decls = shapes([expr], {
      x_i: { kind: "scalar", rows: "1", cols: "1", symmetric: false, value: "" },
    });
    expect(decls[0].key).toBe("x_i");
  });
});
