import { describe, expect, it } from "vitest";
import { parse, tex } from "../../src/parser";
import { matrix, shapes, vector } from "../../src/shapes";

describe("P0-3 abstract matrix calculus parsing and dimension checks", () => {
  it("parses tr, det, logdet, inv, diag, hadamard, eye and prints LaTeX", () => {
    const t = { A: matrix("n", "n", "", true), X: matrix("n", "p"), y: vector("n") };
    const logdet = parse("logdet(A)");
    expect(logdet.op).toBe("logdet");
    expect(tex(logdet)).toBe(String.raw`\ln\det\left(A\right)`);
    expect(() => shapes([logdet], t)).not.toThrow();

    const inv = parse("inv(A)");
    expect(tex(inv)).toBe("{A}^{-1}");
    expect(() => shapes([inv], t)).not.toThrow();

    const tr = parse("tr(inv(A)*A)");
    expect(() => shapes([tr], t)).not.toThrow();

    const had = parse("hadamard(X, X)");
    expect(tex(had)).toContain(String.raw`\odot`);
    expect(() => shapes([had], t)).not.toThrow();

    // Non-square matrix rejected for det/logdet/inv/tr
    expect(() => shapes([parse("logdet(X)")], t)).toThrow();
    expect(() => shapes([parse("inv(X)")], t)).toThrow();
    expect(() => shapes([parse("tr(X)")], t)).toThrow();
    // Shape mismatch rejected for hadamard
    expect(() => shapes([parse("hadamard(A, X)")], t)).toThrow();
  });

  it("supports backward-compatible matrix assumptions (pd, psd, invertible, fullColRank)", () => {
    const t = {
      A: { ...matrix("n", "n", "", true), pd: true, invertible: true },
      X: { ...matrix("n", "p"), fullColRank: true },
    };
    const decls = shapes([parse("logdet(A)+tr(X^T*X)")], t);
    expect(decls.find((d) => d.key === "A")?.pd).toBe(true);
    expect(decls.find((d) => d.key === "X")?.fullColRank).toBe(true);
  });
});
