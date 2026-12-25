import { describe, expect, it } from "vitest";
import { exportCode } from "../../src/codegen";
import { exportDoc } from "../../src/export";
import { cell, documentFile, loadDocument } from "../../src/model";
import { matrix, vector } from "../../src/shapes";

describe("Logistic regression end-to-end document round-trip and export", () => {
  it("saves, reloads, and exports a runnable logistic regression derivation document", () => {
    const intro = cell(
      "로지스틱 회귀의 기호적 로그우도·점수벡터·헤시안 및 완전 분리 반례 검증 문서입니다.",
      {},
      "text",
    );
    const loglik = cell(
      String.raw`\sum_{i=1}^{n}(y_i x_i b - \ln(1+\exp(x_i b)))`,
      { op: "diff", vars: ["b"], order: 1 },
    );
    loglik.label = "로그우도_점수벡터";
    loglik.snapshot = {
      id: "r1",
      version: "SymPy 1.13.3 · mpmath 1.3.0 · 가온셈 0.57.0",
      stale: false,
      result: {
        kind: "expression",
        title: "도함수",
        proof: [
          "유한·기호 범위의 합 기호를 유지한 채 각 항에 미분을 적용했습니다.",
        ],
        rows: [
          {
            id: "r0",
            status: "expression",
            label: "기호 식",
            answer: String.raw`\sum_{i=1}^{n} x_i(y_i - p_i)`,
            conditions: [],
            values: [
              {
                id: "v0",
                label: "",
                latex: String.raw`\sum_{i=1}^{n} x_i(y_i - p_i)`,
                source: String.raw`\sum_{i=1}^{n}(x_i*(y_i-p_i))`,
              },
            ],
          },
        ],
      },
    };

    const matrixForm = cell("X^T * (y - p)", {
      op: "exact",
      table: {
        X: { ...matrix("n", "p"), fullColRank: true },
        y: vector("n"),
        p: vector("n"),
      },
    });
    matrixForm.label = "점수벡터_행렬표현";

    const hessian = cell("-X^T * W * X", {
      op: "exact",
      table: {
        X: { ...matrix("n", "p"), fullColRank: true },
        W: { ...matrix("n", "n", "", true), pd: true, invertible: true },
      },
    });
    hessian.label = "헤시안_행렬표현";

    const doc = documentFile(
      [intro, loglik, matrixForm, hessian],
      "로지스틱 회귀 기호 유도",
    );
    const reloaded = loadDocument(JSON.stringify(doc));
    expect(reloaded.cells).toHaveLength(4);
    expect(reloaded.cells[1].label).toBe("로그우도_점수벡터");

    const md = exportDoc(reloaded, {
      includeSteps: true,
      includeAssumptions: true,
      includeProof: true,
    });
    expect(md).toContain("## 가정 및 기호 선언");
    expect(md).toContain("full rank");
    expect(md).toContain("양의 정부호");
    expect(md).toContain("점수벡터_행렬표현");

    const py = exportCode(reloaded, "python");
    expect(py.code).toContain("(X.T @ (y - p))");
    expect(py.code).toContain("TODO: sum");
    expect(py.warnings.length).toBeGreaterThanOrEqual(1);
  });
});
