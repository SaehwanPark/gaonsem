import { commands, type Op } from "./model";
import type { Expr } from "./parser";
import type { Table } from "./shapes";

export type CommandCategory =
  "algebra" | "solve" | "calculus" | "linear" | "data" | "dynamics" | "visual";

export const categoryLabels: Record<CommandCategory, string> = {
  algebra: "대수·식 정리",
  solve: "방정식·부등식·최적화",
  calculus: "미적분·급수",
  linear: "선형대수·행렬",
  data: "확률·통계·자료",
  dynamics: "미분방정식·신호·제어",
  visual: "그래프·시각화·정의",
};

export const categoryOrder: readonly CommandCategory[] = [
  "algebra",
  "solve",
  "calculus",
  "linear",
  "data",
  "dynamics",
  "visual",
];

export type CommandMeta = {
  category: CommandCategory;
  example: string;
  keywords: readonly string[];
  featured?: boolean;
};

export const commandCatalog: Record<Op, CommandMeta> = {
  exact: {
    category: "algebra",
    example: "1/2 + 1/3 → 5/6",
    keywords: ["계산", "유리수", "분수", "정확", "기본", "산술", "calc"],
    featured: true,
  },
  evaluate: {
    category: "algebra",
    example: "Hold(∫x dx) → x²/2",
    keywords: ["평가", "미평가", "보류", "doit", "전개"],
  },
  transform: {
    category: "algebra",
    example: "1/(x²-1) → 부분분수·통분·삼각정리",
    keywords: [
      "변환",
      "정리",
      "통분",
      "약분",
      "부분분수",
      "계수",
      "분자",
      "분모",
      "삼각",
      "로그",
      "지수",
      "치환",
      "collect",
      "coeff",
      "together",
      "cancel",
      "apart",
      "trigsimp",
      "logcombine",
      "replace",
    ],
  },
  verify: {
    category: "algebra",
    example: "a = b → 동치·반례 판정",
    keywords: ["검증", "동치", "항등식", "같은식", "비교", "check", "equiv"],
  },
  simplify: {
    category: "algebra",
    example: "(x²-4)/(x-2) → x+2 (x≠2)",
    keywords: ["간단히", "약분", "정리", "축약", "simple"],
    featured: true,
  },
  expand: {
    category: "algebra",
    example: "(x+1)² → x²+2x+1",
    keywords: ["풀기", "분배", "괄호풀기", "곱전개"],
    featured: true,
  },
  factor: {
    category: "algebra",
    example: "x²-1 → (x-1)(x+1)",
    keywords: ["곱꼴", "인수", "소인수", "분해"],
    featured: true,
  },
  substitute: {
    category: "algebra",
    example: "x²+1, x=3 → 10",
    keywords: ["넣기", "값넣기", "치환", "subs", "eval"],
    featured: true,
  },
  numeric: {
    category: "algebra",
    example: "√2 → ≈ 1.414213562",
    keywords: ["소수", "근사", "숫자", "수치", "자리수", "approx", "float"],
    featured: true,
  },
  complex: {
    category: "algebra",
    example: "1+i → 극형식 √2·e^(iπ/4)",
    keywords: ["복소", "허수", "극형식", "편각", "켤레", "imag", "polar"],
  },
  solve: {
    category: "solve",
    example: "ax = b → x=b/a (a≠0)",
    keywords: ["해", "근", "풀기", "연립", "방정식", "eq", "equation"],
    featured: true,
  },
  inequality: {
    category: "solve",
    example: "x² < 4 → -2 < x < 2",
    keywords: ["부등식", "범위", "영역", "구간", "ineq"],
  },
  reduce: {
    category: "solve",
    example: "∃x, ax²+bx+c=0 → 판별식 조건",
    keywords: ["조건", "매개변수", "한정사", "존재", "모든", "quantifier"],
  },
  root: {
    category: "solve",
    example: "cos(x)=x → ≈ 0.739085",
    keywords: ["수치근", "이분법", "뉴턴", "근찾기", "newton", "bisect"],
  },
  minimize: {
    category: "solve",
    example: "(x-2)² → 최솟값 0 (x=2)",
    keywords: ["최소", "극값", "최적화", "min", "opt"],
  },
  maximize: {
    category: "solve",
    example: "-x²+4x → 최댓값 4 (x=2)",
    keywords: ["최대", "극값", "최적화", "max", "opt"],
  },
  kkt: {
    category: "solve",
    example: "목적식+제약 → 라그랑주 조건",
    keywords: ["라그랑주", "승수", "제약최적화", "lagrange"],
  },
  diff: {
    category: "calculus",
    example: "x³ → 3x²",
    keywords: ["도함수", "변화율", "편미분", "derivative", "deriv"],
    featured: true,
  },
  implicit: {
    category: "calculus",
    example: "x²+y²=1 → y' = -x/y",
    keywords: ["음함수", "접선기울기", "dy/dx"],
  },
  integrate: {
    category: "calculus",
    example: "2x → x² + C",
    keywords: ["적분", "원시함수", "역도함수", "부정", "integral"],
    featured: true,
  },
  definite: {
    category: "calculus",
    example: "∫₀¹ x² dx → 1/3",
    keywords: ["정적분", "넓이", "구간적분", "이상적분", "수치적분"],
  },
  multiple: {
    category: "calculus",
    example: "∬ xy dy dx → 구간 적분",
    keywords: ["이중적분", "삼중적분", "중적분", "다중적분"],
  },
  limit: {
    category: "calculus",
    example: "sin(x)/x (x→0) → 1",
    keywords: ["극한", "수렴", "발산", "좌극한", "우극한", "lim"],
  },
  taylor: {
    category: "calculus",
    example: "e^x → 1 + x + x²/2 + x³/6",
    keywords: ["급수전개", "매클로린", "근사다항식", "maclaurin", "series"],
  },
  sum: {
    category: "calculus",
    example: "∑ 1/n² → π²/6",
    keywords: ["시그마", "합", "급수", "무한급수", "sigma"],
  },
  statics: {
    category: "calculus",
    example: "수요·효용 → 편미분·탄력성",
    keywords: ["탄력성", "비교정태", "경제", "한계효용", "elasticity"],
  },
  gradient: {
    category: "linear",
    example: "xᵀAx → (A+Aᵀ)x",
    keywords: ["기울기", "구배", "∇", "벡터미분", "grad"],
  },
  differential: {
    category: "linear",
    example: "tr(AX) → tr(A dX)",
    keywords: ["전미분", "행렬미분", "연쇄법칙", "df"],
  },
  jacobian: {
    category: "linear",
    example: "[xy; y²] → 야코비 행렬",
    keywords: ["자코비안", "행렬도함수", "편미분행렬", "jac"],
  },
  hessian: {
    category: "linear",
    example: "x²+xy+y² → 2차 도함수 행렬",
    keywords: ["헤세행렬", "이차미분", "곡률", "hess"],
  },
  matrix: {
    category: "linear",
    example: "[1,2;3,4] → det, 역행렬, rank",
    keywords: ["행렬", "행렬식", "역행렬", "랭크", "rref", "det", "inv"],
  },
  basis: {
    category: "linear",
    example: "영공간·열공간·행공간 기저",
    keywords: ["기저", "차원", "영공간", "nullspace", "span", "열공간"],
  },
  eigen: {
    category: "linear",
    example: "A → 고유값·고유벡터·대각화",
    keywords: ["고유치", "고유벡터", "대각화", "eigenvalue", "특성다항식"],
  },
  decompose: {
    category: "linear",
    example: "A → L·U 또는 Q·R",
    keywords: ["LU", "QR", "행렬분해", "직교분해"],
  },
  svd: {
    category: "linear",
    example: "A → U·Σ·Vᵀ, 의사역행렬",
    keywords: ["특이값", "의사역행렬", "pinv", "최소노름"],
  },
  data: {
    category: "data",
    example: "x,y\\n1,2\\n2,4 → 자료 표",
    keywords: ["데이터", "표", "csv", "tsv", "붙여넣기", "관측"],
  },
  stats: {
    category: "data",
    example: "표본 → 평균·분산·상관계수",
    keywords: ["평균", "중앙값", "표준편차", "분산", "상관", "통계", "corr"],
  },
  test: {
    category: "data",
    example: "표본 → t-검정·p값·신뢰구간",
    keywords: ["검정", "t검정", "유의확률", "p값", "신뢰구간", "이항검정"],
  },
  ols: {
    category: "data",
    example: "y ~ x → 회귀계수·HC1·R²",
    keywords: ["회귀", "최소제곱", "선형회귀", "regression", "hc1"],
  },
  mle: {
    category: "data",
    example: "로그우도 → 모수 추정값",
    keywords: ["우도", "최대우도", "가능도", "추정", "likelihood"],
  },
  distribution: {
    category: "data",
    example: "정규·t·이항 → 확률·분위수",
    keywords: ["분포", "정규분포", "카이제곱", "분위수", "pdf", "cdf", "z값"],
  },
  moments: {
    category: "data",
    example: "g(x) → E[g(x)], Var, Cov",
    keywords: ["기댓값", "평균", "분산", "공분산", "모멘트", "expectation"],
  },
  ode: {
    category: "dynamics",
    example: "y'+y=0 → y = C·e^(-t)",
    keywords: ["미분방정식", "상미방", "일반해", "dsolve"],
  },
  ivp: {
    category: "dynamics",
    example: "y'=f(t,y), y(0)=1 → 수치 궤적",
    keywords: ["초기값", "rk", "수치해", "시뮬레이션", "궤적"],
  },
  phase: {
    category: "dynamics",
    example: "x'=y, y'=-x → 평형점·벡터장",
    keywords: ["위상", "평형점", "안정성", "벡터장", "상평면"],
  },
  recurrence: {
    category: "dynamics",
    example: "xₜ₊₁ = a xₜ + b → 시계열",
    keywords: ["점화식", "차분방정식", "이산시간", "수열"],
  },
  bellman: {
    category: "dynamics",
    example: "보상·전이확률 → 가치·정책",
    keywords: ["동적계획", "벨만", "mdp", "정책반복", "강화학습"],
  },
  heat: {
    category: "dynamics",
    example: "초기 온도 분포 → 열확산",
    keywords: ["열방정식", "편미방", "pde", "확산", "온도"],
  },
  laplace: {
    category: "dynamics",
    example: "e^(-at) → 1/(s+a)",
    keywords: ["라플라스", "역라플라스", "전달함수", "s영역"],
  },
  fourier: {
    category: "dynamics",
    example: "주기함수 → 푸리에 급수·변환",
    keywords: ["푸리에", "급수", "주파수", "스펙트럼"],
  },
  dft: {
    category: "dynamics",
    example: "표본 신호 → 주파수 스펙트럼",
    keywords: ["fft", "dft", "푸리에", "스펙트럼", "신호처리", "주파수"],
  },
  control: {
    category: "dynamics",
    example: "G(s) → 보드 선도·계단 응답",
    keywords: ["보드", "bode", "제어", "전달함수", "안정성", "응답"],
  },
  plot: {
    category: "visual",
    example: "sin(x) → 2D 함수 곡선",
    keywords: ["그래프", "그리기", "곡선", "도표", "차트", "graph", "draw"],
    featured: true,
  },
  contour: {
    category: "visual",
    example: "x²+y² → 등고선·제약 영역",
    keywords: ["등고선", "영역", "레벨셋", "2변수"],
  },
  surface: {
    category: "visual",
    example: "x²-y² → 3D 곡면·단면",
    keywords: ["3d", "곡면", "입체", "단면", "surface"],
  },
  sweep: {
    category: "visual",
    example: "매개변수 목록 → 결과 비교표",
    keywords: ["반복", "비교표", "스윕", "민감도", "매개변수표"],
  },
  define: {
    category: "visual",
    example: "f(x) = x²+1 → 다음 셀에서 재사용",
    keywords: ["함수정의", "선언", "사용자함수", "def", "function"],
  },
};

const allOps = Object.keys(commands) as Op[];

export const featuredCommands: readonly Op[] = allOps.filter(
  (op) => commandCatalog[op].featured,
);

function rankMatch(op: Op, raw: string): number | null {
  const meta = commandCatalog[op];
  const label = commands[op].toLowerCase();
  const compactLabel = label.replace(/\s+/g, "");
  const key = op.toLowerCase();

  if (raw.startsWith("/")) {
    const kq = raw.slice(1).trim();
    if (!kq) return 0;
    if (key === kq) return 0;
    if (key.startsWith(kq)) return 1;
    if (key.includes(kq)) return 2;
    return null;
  }

  const compact = raw.replace(/\s+/g, "");
  if (key === raw || label === raw || compactLabel === compact) return 0;
  if (
    key.startsWith(raw) ||
    label.startsWith(raw) ||
    compactLabel.startsWith(compact)
  )
    return 1;
  if (
    label.includes(raw) ||
    compactLabel.includes(compact) ||
    key.includes(raw)
  )
    return 2;
  if (
    meta.keywords.some((kw) => {
      const k = kw.toLowerCase();
      return k === raw || k === compact || k.startsWith(raw);
    })
  )
    return 3;
  if (
    meta.keywords.some((kw) => {
      const k = kw.toLowerCase();
      return k.includes(raw) || k.replace(/\s+/g, "").includes(compact);
    })
  )
    return 4;
  if (meta.example.toLowerCase().includes(raw)) return 5;
  return null;
}

export function searchCommands(query: string): Op[] {
  const q = query.toLowerCase().trim();
  if (!q)
    return [
      ...featuredCommands,
      ...allOps.filter((op) => !commandCatalog[op].featured),
    ];

  const scored: { op: Op; rank: number; order: number }[] = [];
  for (let order = 0; order < allOps.length; order++) {
    const op = allOps[order];
    const rank = rankMatch(op, q);
    if (rank !== null) scored.push({ op, rank, order });
  }
  scored.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const af = commandCatalog[a.op].featured ? 0 : 1;
    const bf = commandCatalog[b.op].featured ? 0 : 1;
    if (af !== bf) return af - bf;
    return a.order - b.order;
  });
  return scored.map((item) => item.op);
}

export type CommandGroup = {
  category: CommandCategory;
  label: string;
  ops: Op[];
};

export function groupCommandsByCategory(
  ops: readonly Op[] = allOps,
): CommandGroup[] {
  const groups: CommandGroup[] = [];
  for (const category of categoryOrder) {
    const items = ops.filter((op) => commandCatalog[op].category === category);
    if (items.length > 0) {
      groups.push({ category, label: categoryLabels[category], ops: items });
    }
  }
  return groups;
}

export type InputShape =
  | "empty"
  | "data"
  | "define"
  | "inequality"
  | "equation"
  | "matrixDeclared"
  | "matrixLiteral"
  | "numeric"
  | "multivar"
  | "univar";

function containsOp(e: Expr, match: (op: string) => boolean): boolean {
  if (match(e.op)) return true;
  return e.args.some((child) => containsOp(child, match));
}

function looksLikeTable(source: string): boolean {
  if (/[=\\]/.test(source)) return false;
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return false;
  return lines.every((line) => line.split(/[,\t]/).length >= 2);
}

export function suggestCommands(input: {
  source: string;
  op: Op;
  exprs?: readonly Expr[];
  vars?: readonly string[];
  table?: Table;
}): { kind: InputShape; ops: Op[] } {
  const { source, op, exprs = [], vars = [], table = {} } = input;
  if (!source.trim()) return { kind: "empty", ops: [] };
  if (op === "data") return { kind: "data", ops: [] };
  if (op === "define") return { kind: "define", ops: [] };
  if (!exprs.length) {
    return looksLikeTable(source)
      ? { kind: "data", ops: ["data"] }
      : { kind: "empty", ops: [] };
  }

  const varCount = vars.length;
  const hasInequality = exprs.some((e) =>
    containsOp(e, (x) => ["<", ">", "<=", ">="].includes(x)),
  );
  if (hasInequality) {
    return {
      kind: "inequality",
      ops:
        varCount === 2
          ? ["inequality", "reduce", "contour"]
          : ["inequality", "reduce", "plot"],
    };
  }

  const hasEquation = exprs.some((e) => containsOp(e, (x) => x === "="));
  if (hasEquation) {
    return {
      kind: "equation",
      ops:
        varCount > 1
          ? ["solve", "implicit", "reduce", "root"]
          : ["solve", "plot", "root", "verify"],
    };
  }

  const hasDeclaredShape = vars.some((k) => {
    const kind = table[k]?.kind;
    return kind === "vector" || kind === "matrix";
  });
  if (hasDeclaredShape) {
    return {
      kind: "matrixDeclared",
      ops: ["gradient", "jacobian", "hessian", "differential"],
    };
  }

  const hasMatrixLiteral = exprs.some((e) =>
    containsOp(e, (x) => x === "matrix"),
  );
  if (hasMatrixLiteral) {
    return {
      kind: "matrixLiteral",
      ops: ["matrix", "eigen", "decompose", "svd"],
    };
  }

  if (varCount === 0) {
    return {
      kind: "numeric",
      ops: ["exact", "numeric", "simplify", "factor"],
    };
  }
  if (varCount >= 2) {
    return {
      kind: "multivar",
      ops: ["diff", "gradient", "minimize", "contour"],
    };
  }
  return {
    kind: "univar",
    ops: ["simplify", "factor", "diff", "plot"],
  };
}
