import { describe, expect, it } from "vitest";
import { cell, documentFile, prepare } from "../../src/model";
import { parse, tex } from "../../src/parser";

describe("P1-2 special functions and implicit differentiation", () => {
  it("parses and prints gamma, loggamma, digamma, trigamma, beta, erf, erfc, lambertw", () => {
    expect(tex(parse("gamma(a)"))).toBe(String.raw`\Gamma\left(a\right)`);
    expect(tex(parse("loggamma(a)"))).toBe(String.raw`\ln\Gamma\left(a\right)`);
    expect(tex(parse("digamma(a)"))).toBe(String.raw`\psi\left(a\right)`);
    expect(tex(parse("psi(a)"))).toBe(String.raw`\psi\left(a\right)`);
    expect(tex(parse("trigamma(a)"))).toBe(String.raw`\psi_1\left(a\right)`);
    expect(tex(parse("beta(a, b)"))).toBe(String.raw`\operatorname{B}\left(a,b\right)`);
    expect(tex(parse("erf(x)"))).toBe(String.raw`\operatorname{erf}\left(x\right)`);
    expect(tex(parse("erfc(x)"))).toBe(String.raw`\operatorname{erfc}\left(x\right)`);
    expect(tex(parse("lambertw(x)"))).toBe(String.raw`W\left(x\right)`);
  });

  it("prepares implicit differentiation with two variables", () => {
    const c = cell("x^2 + y^2 = 1", { op: "implicit", vars: ["x", "y"] });
    const req = prepare(c, documentFile([c]));
    expect(req.op).toBe("implicit");
    expect(req.vars).toEqual(["x", "y"]);
  });
});
