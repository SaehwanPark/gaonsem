import { type Cell, type Doc, expressions } from "./model";
import type { Expr } from "./parser";

export type TargetLang = "python" | "r" | "julia";
export type CodeExport = { code: string; warnings: string[] };

const CONST_MAP: Record<TargetLang, Record<string, string>> = {
  python: { pi: "np.pi", e: "np.e", i: "1j", inf: "np.inf" },
  r: { pi: "pi", e: "exp(1)", i: "1i", inf: "Inf" },
  julia: { pi: "pi", e: "exp(1)", i: "im", inf: "Inf" },
};

const UNARY_MAP: Record<TargetLang, Record<string, string>> = {
  python: {
    sin: "np.sin",
    cos: "np.cos",
    tan: "np.tan",
    asin: "np.arcsin",
    acos: "np.arccos",
    atan: "np.arctan",
    sinh: "np.sinh",
    cosh: "np.cosh",
    tanh: "np.tanh",
    exp: "np.exp",
    ln: "np.log",
    sqrt: "np.sqrt",
    abs: "np.abs",
    gamma: "sp.gamma",
    loggamma: "sp.gammaln",
    digamma: "sp.digamma",
    trigamma: "lambda z: sp.polygamma(1, z)",
    erf: "sp.erf",
    erfc: "sp.erfc",
    lambertw: "lambda z: sp.lambertw(z).real",
  },
  r: {
    sin: "sin",
    cos: "cos",
    tan: "tan",
    asin: "asin",
    acos: "acos",
    atan: "atan",
    sinh: "sinh",
    cosh: "cosh",
    tanh: "tanh",
    exp: "exp",
    ln: "log",
    sqrt: "sqrt",
    abs: "abs",
    gamma: "gamma",
    loggamma: "lgamma",
    digamma: "digamma",
    trigamma: "trigamma",
    erf: "pracma::erf",
    erfc: "pracma::erfc",
    lambertw: "gsl::lambert_W0",
  },
  julia: {
    sin: "sin",
    cos: "cos",
    tan: "tan",
    asin: "asin",
    acos: "acos",
    atan: "atan",
    sinh: "sinh",
    cosh: "cosh",
    tanh: "tanh",
    exp: "exp",
    ln: "log",
    sqrt: "sqrt",
    abs: "abs",
    gamma: "SpecialFunctions.gamma",
    loggamma: "SpecialFunctions.loggamma",
    digamma: "SpecialFunctions.digamma",
    trigamma: "SpecialFunctions.trigamma",
    erf: "SpecialFunctions.erf",
    erfc: "SpecialFunctions.erfc",
    lambertw: "LambertW.lambertw",
  },
};

function sanitizeIdent(name: string) {
  return name.replace(/[^\p{L}\p{N}_]/gu, "_").replace(/^(\d)/, "_$1");
}

function compileExpr(
  e: Expr,
  lang: TargetLang,
  warnings: string[],
  isMatrix = false,
): string {
  const rec = (child: Expr, mat = false) =>
    compileExpr(child, lang, warnings, mat);
  switch (e.op) {
    case "num":
      return e.value;
    case "sym":
      return sanitizeIdent(e.value);
    case "const":
      return CONST_MAP[lang][e.value] ?? e.value;
    case "neg":
      return `(-${rec(e.args[0])})`;
    case "+":
    case "-":
      return `(${rec(e.args[0])} ${e.op} ${rec(e.args[1])})`;
    case "*":
      if (lang === "python" && isMatrix)
        return `(${rec(e.args[0], true)} @ ${rec(e.args[1], true)})`;
      if (lang === "r" && isMatrix)
        return `(${rec(e.args[0], true)} %*% ${rec(e.args[1], true)})`;
      return `(${rec(e.args[0])} * ${rec(e.args[1])})`;
    case "/":
      return `(${rec(e.args[0])} / ${rec(e.args[1])})`;
    case "^":
      return lang === "python"
        ? `(${rec(e.args[0])} ** ${rec(e.args[1])})`
        : `(${rec(e.args[0])} ^ ${rec(e.args[1])})`;
    case "=":
      return `${rec(e.args[0])} == ${rec(e.args[1])}`;
    case "!=":
    case "<":
    case ">":
    case "<=":
    case ">=":
      return `(${rec(e.args[0])} ${e.op} ${rec(e.args[1])})`;
    case "and":
      return e.args
        .map((c) => rec(c))
        .join(lang === "python" ? " and " : lang === "r" ? " & " : " && ");
    case "matrix": {
      const cols = Number(e.value);
      const rows: string[] = [];
      for (let r = 0; r < e.args.length; r += cols) {
        rows.push(
          e.args
            .slice(r, r + cols)
            .map((c) => rec(c))
            .join(", "),
        );
      }
      if (lang === "python")
        return `np.array([${rows.map((r) => `[${r}]`).join(", ")}])`;
      if (lang === "r")
        return `matrix(c(${e.args.map((c) => rec(c)).join(", ")}), ncol=${cols}, byrow=TRUE)`;
      return `[${rows.map((r) => r.replace(/, /g, " ")).join("; ")}]`;
    }
    case "transpose":
      return lang === "python"
        ? `${rec(e.args[0])}.T`
        : lang === "r"
          ? `t(${rec(e.args[0])})`
          : `transpose(${rec(e.args[0])})`;
    case "inv":
      return lang === "python"
        ? `np.linalg.inv(${rec(e.args[0])})`
        : lang === "r"
          ? `solve(${rec(e.args[0])})`
          : `inv(${rec(e.args[0])})`;
    case "tr":
      return lang === "python"
        ? `np.trace(${rec(e.args[0])})`
        : lang === "r"
          ? `sum(diag(${rec(e.args[0])}))`
          : `tr(${rec(e.args[0])})`;
    case "det":
      return lang === "python"
        ? `np.linalg.det(${rec(e.args[0])})`
        : `det(${rec(e.args[0])})`;
    case "logdet":
      return lang === "python"
        ? `np.linalg.slogdet(${rec(e.args[0])})[1]`
        : lang === "r"
          ? `as.numeric(determinant(${rec(e.args[0])}, logarithm=TRUE)$modulus)`
          : `logdet(${rec(e.args[0])})`;
    case "diag":
      return lang === "python"
        ? `np.diag(${rec(e.args[0])})`
        : `diag(${rec(e.args[0])})`;
    case "eye":
      return lang === "python"
        ? `np.eye(${rec(e.args[0])})`
        : lang === "r"
          ? `diag(${rec(e.args[0])})`
          : `I(${rec(e.args[0])})`;
    case "hadamard":
      return lang === "julia"
        ? `(${rec(e.args[0])} .* ${rec(e.args[1])})`
        : `(${rec(e.args[0])} * ${rec(e.args[1])})`;
    case "norm":
      return lang === "python"
        ? `np.linalg.norm(${rec(e.args[0])})`
        : lang === "r"
          ? `norm(${rec(e.args[0])}, type="${e.value === "F" ? "F" : "2"}")`
          : `norm(${rec(e.args[0])})`;
    case "beta":
      return lang === "python"
        ? `sp.beta(${rec(e.args[0])}, ${rec(e.args[1])})`
        : `beta(${rec(e.args[0])}, ${rec(e.args[1])})`;
    case "piecewise": {
      const defVal = rec(e.args[e.args.length - 1]);
      let out = defVal;
      for (let k = e.args.length - 3; k >= 0; k -= 2) {
        const val = rec(e.args[k]);
        const cond = rec(e.args[k + 1]);
        out =
          lang === "python"
            ? `np.where(${cond}, ${val}, ${out})`
            : lang === "r"
              ? `ifelse(${cond}, ${val}, ${out})`
              : `(${cond} ? ${val} : ${out})`;
      }
      return out;
    }
    case "sum":
    case "prod":
    case "int":
    case "diff_inert":
    case "limit":
    case "hold":
    case "subs":
    case "invoke":
      warnings.push(
        `미지원·미평가 기호 연산(${e.op}${e.value ? `:${e.value}` : ""})이 포함되어 수동 구현이 필요합니다.`,
      );
      return lang === "python"
        ? `None  # TODO: ${e.op}${e.value ? `(${e.value})` : ""}`
        : lang === "r"
          ? `NA  # TODO: ${e.op}${e.value ? `(${e.value})` : ""}`
          : `nothing  # TODO: ${e.op}${e.value ? `(${e.value})` : ""}`;
    default: {
      const fn = UNARY_MAP[lang][e.op];
      if (fn && e.args.length === 1) return `${fn}(${rec(e.args[0])})`;
      warnings.push(`변환할 수 없는 연산(${e.op})이 포함되어 있습니다.`);
      return `# TODO: ${e.op}`;
    }
  }
}

export function exportCode(doc: Doc, lang: TargetLang): CodeExport {
  const warnings: string[] = [];
  const header =
    lang === "python"
      ? [
          `# ${doc.name} (가온셈 내보내기 · Python / NumPy / SciPy)`,
          "import numpy as np",
          "from scipy import special as sp",
        ]
      : lang === "r"
        ? [`# ${doc.name} (가온셈 내보내기 · R)`]
        : [
            `# ${doc.name} (가온셈 내보내기 · Julia)`,
            "using LinearAlgebra, SpecialFunctions",
          ];
  const lines = [...header, ""];
  let stepIdx = 0;
  for (const c of doc.cells) {
    if (c.kind === "text") {
      if (c.source.trim()) lines.push(`# ${c.source.replace(/\n/g, "\n# ")}`);
      continue;
    }
    stepIdx++;
    const label = sanitizeIdent(c.label?.trim() || `expr_${stepIdx}`);
    const hasMatrix = Object.values(c.settings.table).some(
      (d) => d.kind !== "scalar",
    );
    if (c.settings.assume.trim())
      lines.push(`# 가정: ${c.settings.assume.trim()}`);
    try {
      const es = expressions(c, doc);
      const cellWarnings: string[] = [];
      const compiled = es.map((e) =>
        compileExpr(e, lang, cellWarnings, hasMatrix),
      );
      if (cellWarnings.length) {
        for (const w of cellWarnings) lines.push(`# 주의: ${w}`);
        warnings.push(...cellWarnings.map((w) => `[${label}] ${w}`));
      }
      const rhs = compiled.length === 1 ? compiled[0] : `[${compiled.join(", ")}]`;
      lines.push(
        lang === "r" ? `${label} <- ${rhs}` : `${label} = ${rhs}`,
      );
    } catch {
      const msg = "식을 파싱할 수 없어 원문 주석으로만 내보냈습니다.";
      lines.push(`# 주의: ${msg}`);
      lines.push(`# 원문: ${c.source.replace(/\n/g, " ")}`);
      warnings.push(`[${label}] ${msg}`);
    }
    if (c.snapshot && !c.snapshot.stale) {
      for (const r of c.snapshot.result.rows) {
        if (r.conditions.length)
          lines.push(
            `# 적용 조건: ${r.conditions.map((t) => t.source).join(", ")}`,
          );
      }
    }
    lines.push("");
  }
  return { code: lines.join("\n"), warnings };
}

export function batchTransformCells(
  doc: Doc,
  cellIds: readonly string[],
  op: Cell["settings"]["op"],
  options?: Record<string, string>,
): Doc {
  const targets = new Set(cellIds);
  return {
    ...doc,
    cells: doc.cells.map((c) => {
      if (c.kind !== "math" || !targets.has(c.id)) return c;
      return {
        ...c,
        rev: c.rev + 1,
        settings: {
          ...c.settings,
          op,
          options: options ? { ...c.settings.options, ...options } : c.settings.options,
        },
        snapshot: c.snapshot && { ...c.snapshot, stale: true },
      };
    }),
  };
}
