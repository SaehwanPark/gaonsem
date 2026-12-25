import { describe, expect, it } from "vitest";
import { cell, documentFile, prepare } from "../../src/model";
import { Diagnostic } from "../../src/parser";

describe("P1-1 conditional reduce and KKT analysis", () => {
  it("prepares reduce with quantifier option and rejects non-relational input", () => {
    const good = cell("x^2 + a*x + b = 0", {
      op: "reduce",
      vars: ["x"],
      options: { quantifier: "∃" },
    });
    const req = prepare(good, documentFile([good]));
    expect(req.op).toBe("reduce");
    expect(req.options.quantifier).toBe("∃");

    const bad = cell("x^2 + a*x + b", { op: "reduce", vars: ["x"] });
    expect(() => prepare(bad, documentFile([bad]))).toThrow(Diagnostic);
  });

  it("prepares kkt with closed constraints", () => {
    const c = cell("x^2 + y^2", {
      op: "kkt",
      vars: ["x", "y"],
      constraints: "x + y <= 1",
    });
    const req = prepare(c, documentFile([c]));
    expect(req.op).toBe("kkt");
    expect(req.tests).toHaveLength(1);
  });
});
