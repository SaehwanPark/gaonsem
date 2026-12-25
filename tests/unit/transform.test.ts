import { describe, expect, it } from "vitest";
import { cell, documentFile, prepare } from "../../src/model";
import { Diagnostic } from "../../src/parser";

describe("P0-2 targeted transform and equivalence verification", () => {
  it("prepares transform options including AST path and target", () => {
    const c = cell("a*x^2 + b*x^2 + c*x + d", {
      op: "transform",
      options: { method: "정리(collect)", target: "x", path: "0" },
    });
    const req = prepare(c, documentFile([c]));
    expect(req.op).toBe("transform");
    expect(req.options.method).toBe("정리(collect)");
    expect(req.options.path).toBe("0");
    expect(typeof req.options.target).toBe("object");
  });

  it("requires an equality for verify command", () => {
    const bad = cell("x^2 - 1", { op: "verify" });
    expect(() => prepare(bad, documentFile([bad]))).toThrow(Diagnostic);

    const good = cell("(x^2-1)/(x-1) = x+1", { op: "verify" });
    const req = prepare(good, documentFile([good]));
    expect(req.op).toBe("verify");
    expect(req.es[0].op).toBe("=");
  });
});
