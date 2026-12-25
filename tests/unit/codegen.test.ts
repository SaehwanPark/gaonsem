import { describe, expect, it } from "vitest";
import { batchTransformCells, exportCode } from "../../src/codegen";
import { exportDoc } from "../../src/export";
import { cell, documentFile, loadDocument } from "../../src/model";
import { matrix } from "../../src/shapes";

describe("P1-3 reproducible derivation export and codegen", () => {
  it("preserves optional cell labels across save/load and includes assumptions in Markdown export", () => {
    const c1 = cell("logdet(A) + x^2", {
      op: "exact",
      assume: "x > 0",
      table: { A: { ...matrix("n", "n", "", true), pd: true, invertible: true } },
    });
    c1.label = "목적함수";
    const doc = loadDocument(JSON.stringify(documentFile([c1], "테스트 유도")));
    expect(doc.cells[0].label).toBe("목적함수");

    const fullMd = exportDoc(doc, {
      includeSteps: true,
      includeAssumptions: true,
      includeProof: true,
    });
    expect(fullMd).toContain("## 가정 및 기호 선언");
    expect(fullMd).toContain("양의 정부호");
    expect(fullMd).toContain("목적함수");

    const briefMd = exportDoc(doc, {
      includeSteps: false,
      includeAssumptions: false,
      includeProof: false,
    });
    expect(briefMd).not.toContain("## 가정 및 기호 선언");
  });

  it("exports Python, R, Julia code and warns explicitly on inert or undefined operations", () => {
    const c1 = cell("exp(-x^2) + loggamma(a)", { op: "exact" });
    c1.label = "밀도_핵";
    const c2 = cell(String.raw`\sum_{i=1}^{n}(x_i)`, { op: "exact" });
    c2.label = "기호합";
    const doc = documentFile([c1, c2], "코드 내보내기");

    const py = exportCode(doc, "python");
    expect(py.code).toContain("import numpy as np");
    expect(py.code).toContain("sp.gammaln(a)");
    expect(py.code).toContain("TODO: sum");
    expect(py.warnings).toHaveLength(1);

    const r = exportCode(doc, "r");
    expect(r.code).toContain("밀도_핵 <-");
    expect(r.code).toContain("lgamma(a)");
    expect(r.warnings).toHaveLength(1);

    const jl = exportCode(doc, "julia");
    expect(jl.code).toContain("SpecialFunctions.loggamma(a)");
    expect(jl.warnings).toHaveLength(1);
  });

  it("batch-applies transform command to selected cells and marks snapshots stale", () => {
    const a = cell("(x+1)^2", { op: "exact" });
    a.snapshot = {
      id: "r1",
      version: "test",
      stale: false,
      result: {
        kind: "expression",
        title: "정확한 값",
        proof: [],
        rows: [
          {
            id: "r0",
            status: "expression",
            label: "",
            answer: "(x+1)^2",
            conditions: [],
            values: [],
          },
        ],
      },
    };
    const b = cell("x^2 - 1", { op: "exact" });
    const next = batchTransformCells(documentFile([a, b]), [a.id], "transform", {
      method: "대수 전개(expand)",
    });
    expect(next.cells[0].settings.op).toBe("transform");
    expect(next.cells[0].snapshot?.stale).toBe(true);
    expect(next.cells[1].settings.op).toBe("exact");
  });
});
