import type { Op, Settings } from "../src/model";

export type StepSpec = {
  /** Short label for this step within a card, e.g. "1단계 · 약분" */
  label?: string;
  /** Exact input text typed in the cell */
  source: string;
  /** Operation command */
  op: Op;
  /** Optional cell settings override */
  settings?: Partial<Settings>;
  /** Chain from a previous step's result (0-based index) */
  follow?: {
    step: number;
    row?: number;
    value?: number;
    approx?: boolean;
  };
  /** Link to an earlier define cell index (so f(3) resolves f) */
  usesDefine?: number;
  /** Expected input diagnostic error (for error-handling demos) */
  expectError?: boolean;
  /** Brief note displayed under this step */
  note?: string;
};

export type CaseSpec = {
  id: string;
  section: "basics" | "math" | "engineering" | "economics";
  title: string;
  summary: string;
  tags: string[];
  steps: StepSpec[];
  takeaway: string;
};

export type RefCategory =
  | "식 변환과 평가"
  | "방정식과 해집합"
  | "미적분과 급수"
  | "선형대수"
  | "미분과 최적화"
  | "미분방정식과 동학"
  | "확률과 자료 분석"
  | "변환과 공학"
  | "사용자 함수와 시각화";

export type CommandSpec = {
  op: Op;
  category: RefCategory;
  summary: string;
  inputs: string;
  support: "real" | "complex" | "both";
  caveat: string;
  example: StepSpec;
  /** Optional setup step (e.g., define or data) before running example */
  setup?: StepSpec;
};

export const REF_CATEGORIES: RefCategory[] = [
  "식 변환과 평가",
  "방정식과 해집합",
  "미적분과 급수",
  "선형대수",
  "미분과 최적화",
  "미분방정식과 동학",
  "확률과 자료 분석",
  "변환과 공학",
  "사용자 함수와 시각화",
];

// Helpers for matrix/vector declarations matching src/shapes.ts
const vec = (rows: string, value = "") => ({
  kind: "vector" as const,
  rows,
  cols: "1",
  symmetric: false,
  value,
});
const mat = (
  rows: string,
  cols: string,
  value = "",
  opts: {
    symmetric?: boolean;
    invertible?: boolean;
    pd?: boolean;
    psd?: boolean;
    fullColRank?: boolean;
  } = {},
) => ({
  kind: "matrix" as const,
  rows,
  cols,
  symmetric: opts.symmetric ?? false,
  ...(opts.invertible ? { invertible: true } : {}),
  ...(opts.pd ? { pd: true } : {}),
  ...(opts.psd ? { psd: true } : {}),
  ...(opts.fullColRank ? { fullColRank: true } : {}),
  value,
});
const scalar = (value = "") => ({
  kind: "scalar" as const,
  rows: "1",
  cols: "1",
  symmetric: false,
  value,
});

// ============================================================
// Part 1: 처음 사용자를 위한 기초 기능 시연 (12 cases)
// ============================================================
export const BASIC_CASES: CaseSpec[] = [
  {
    id: "basic-exact-arithmetic",
    section: "basics",
    title: "1. 첫 계산과 정확한 수",
    summary:
      "가온셈은 JavaScript 부동소수점 대신 임의 크기 정수와 정확한 유리수로 먼저 계산합니다.",
    tags: ["/exact", "정확식", "기초"],
    steps: [
      {
        label: "큰 정수",
        source: "2^{100}+1",
        op: "exact",
        note: "31자리 정수 모두 반올림이나 자릿수 손실 없이 보존됩니다.",
      },
      {
        label: "분수 덧셈",
        source: "\\frac{1}{3}+\\frac{1}{6}",
        op: "exact",
      },
      {
        label: "유한소수의 정확한 해석",
        source: "0.1+0.2",
        op: "exact",
        note: "0.1과 0.2를 1/10, 2/10 유리수로 읽어 0.30000000000000004가 아닌 정확한 3/10을 반환합니다.",
      },
    ],
    takeaway:
      "수식 입력의 유한소수는 정확한 유리수로 변환되며, 관측 자료표(/data)의 소수는 근사 자료로 구분해 보관합니다.",
  },
  {
    id: "basic-numeric-precision",
    section: "basics",
    title: "2. 유효자릿수와 근삿값 평가",
    summary:
      "정확식은 그대로 유지한 채 원하는 자릿수로 근삿값을 따로 계산합니다. 두 항의 작은 차이에서도 자릿수 소실이 발생하지 않습니다.",
    tags: ["/numeric", "정밀도", "반올림 보장"],
    steps: [
      {
        label: "50자리 제곱근",
        source: "\\sqrt{2}",
        op: "numeric",
        settings: { digits: 50 },
      },
      {
        label: "작은 차이 확인",
        source: "\\sqrt{2}-\\frac{99}{70}",
        op: "numeric",
        settings: { digits: 10 },
        note: "두 항을 먼저 반올림해 빼는 대신 정확식에서 구간 반올림이 일치하는 10자리를 보장합니다.",
      },
    ],
    takeaway:
      "요청 자릿수는 1~1000자리까지 지정할 수 있으며, 오차 구간을 확인할 수 없으면 '정확도 미확인'으로 구분해 표시합니다.",
  },
  {
    id: "basic-simplify-hole",
    section: "basics",
    title: "3. 전개·인수분해·약분과 제외점 추적",
    summary:
      "분모가 약분되어 사라져도 원래 분모가 0이 되는 조건을 결과와 함께 보관하고, 후속 대입 셀에서 자동으로 다시 검사합니다.",
    tags: ["/expand", "/factor", "/simplify", "/substitute", "정의역"],
    steps: [
      {
        label: "전개",
        source: "(x-1)^2",
        op: "expand",
      },
      {
        label: "약분",
        source: "\\frac{x^2-4}{x-2}",
        op: "simplify",
        note: "결과 x+2 옆에 원래 분모에서 온 조건 x≠2가 붙습니다.",
      },
      {
        label: "제외점 대입 (x=2)",
        source: "x+2",
        op: "substitute",
        follow: { step: 1, row: 0, value: 0 },
        settings: { bindings: "x=2" },
        note: "조건 x≠2를 위반하므로 식 평가 전에 정의되지 않음을 알립니다.",
      },
      {
        label: "허용점 대입 (x=3)",
        source: "x+2",
        op: "substitute",
        follow: { step: 1, row: 0, value: 0 },
        settings: { bindings: "x=3" },
      },
    ],
    takeaway:
      "약분 뒤에도 조건이 따라다니므로, 실수로 분모가 0인 점을 대입해 잘못된 유한값을 얻는 일을 막을 수 있습니다.",
  },
  {
    id: "basic-sqrt-abs-diff",
    section: "basics",
    title: "4. 근호 단순화와 구간별 미분",
    summary:
      "실수 전체에서 √(x²)은 x가 아닌 |x|입니다. 미분 시 꺾이는 점을 분리하고, 가정을 추가하면 결과도 달라집니다.",
    tags: ["/simplify", "/diff", "가정", "절댓값"],
    steps: [
      {
        label: "가정 없는 단순화",
        source: "\\sqrt{x^2}",
        op: "simplify",
      },
      {
        label: "|x|의 1차 미분",
        source: "|x|",
        op: "diff",
        follow: { step: 0, row: 0, value: 0 },
        settings: { vars: ["x"], order: 1 },
        note: "x<0에서는 −1, x>0에서는 1, x=0에서는 미분 불가능으로 나뉩니다.",
      },
      {
        label: "x>0 가정 추가",
        source: "\\sqrt{x^2}",
        op: "simplify",
        settings: { assume: "x>0" },
      },
      {
        label: "가정 아래 미분",
        source: "x",
        op: "diff",
        follow: { step: 2, row: 0, value: 0 },
        settings: { vars: ["x"], order: 1 },
      },
    ],
    takeaway:
      "노트북에서 앞 셀의 가정을 x>0으로 고치면 연결된 뒤 셀에 '재계산 필요'가 자동으로 표시됩니다.",
  },
  {
    id: "basic-conditional-solve",
    section: "basics",
    title: "5. 조건별 방정식 풀이와 가짜 해 제외",
    summary:
      "매개변수가 있는 방정식은 0으로 나누기 전에 경우를 나눕니다. 분모를 없앤 뒤 생긴 가짜 해는 자동으로 제외합니다.",
    tags: ["/solve", "조건 분기", "가짜 해"],
    steps: [
      {
        label: "일차방정식 세 경우",
        source: "a x = b",
        op: "solve",
        settings: { vars: ["x"] },
      },
      {
        label: "이차방정식 다섯 경우",
        source: "a x^2 = b",
        op: "solve",
        settings: { vars: ["x"] },
      },
      {
        label: "가짜 해 제외",
        source: "\\frac{x^2-1}{x-1}=2",
        op: "solve",
        settings: { vars: ["x"] },
        note: "후보 x=1은 원식 분모를 0으로 만들므로 제외하고 해 없음(∅)으로 판정합니다.",
      },
      {
        label: "실수 해 없음",
        source: "x^2+1=0",
        op: "solve",
        settings: { vars: ["x"] },
      },
    ],
    takeaway:
      "첫 번째 답에 a=3, b=1을 대입하면 정확한 1/3을 얻고, a=0, b=0을 넣으면 조건 불충족 경고와 함께 원래 풀이로 돌아갈 수 있습니다.",
  },
  {
    id: "basic-linear-system",
    section: "basics",
    title: "6. 연립방정식과 자유변수",
    summary:
      "연립방정식은 한 줄에 하나씩 입력합니다. 매개변수에 따라 유일해·무수히 많은 해·해 없음이 모두 구분됩니다.",
    tags: ["/solve", "연립방정식", "자유변수"],
    steps: [
      {
        label: "유일해",
        source: "x+y=3\nx-y=1",
        op: "solve",
        settings: { vars: ["x", "y"] },
      },
      {
        label: "매개변수가 있는 두 직선",
        source: "x+y=2\nx+a y=b",
        op: "solve",
        settings: { vars: ["x", "y"] },
        note: "a=1, b=2일 때만 자유변수 t가 생기고, a≠1일 때의 t는 고정된 식입니다.",
      },
    ],
    takeaway:
      "원문 모드에서 Enter로 줄을 바꿔 연립식을 입력하고, '변수 선택'에서 풀 미지수와 매개변수를 명확히 구분하세요.",
  },
  {
    id: "basic-partial-unresolved",
    section: "basics",
    title: "7. 부분 해와 미해결 범위 구분",
    summary:
      "일부 해만 찾고 나머지 범위를 끝까지 증명하지 못했다면 '해 없음'이나 '완전한 해'로 속이지 않고 미해결로 남깁니다.",
    tags: ["/solve", "미해결", "부분 해"],
    steps: [
      {
        label: "초월방정식 풀이",
        source: "\\sin(x)=x/2",
        op: "solve",
        settings: { vars: ["x"] },
        note: "x=0을 확인하더라도 나머지 실근의 완전성 미확인을 함께 알립니다.",
      },
    ],
    takeaway:
      "확인된 일부 해를 찾은 뒤 /root로 구간을 지정해 양의 근을 수치로 탐색할 수 있습니다 (고급 공학 사례 8 참고).",
  },
  {
    id: "basic-transform-verify",
    section: "basics",
    title: "8. 목적별 식 변환과 동치 검증",
    summary:
      "단순화 한 가지 대신 정리·통분·부분분수 같은 목적별 변환(/transform)과 두 식의 동치 판정(/verify)을 제공합니다.",
    tags: ["/transform", "/verify", "반례"],
    steps: [
      {
        label: "x 기준 정리(collect)",
        source: "a x^2 + b x^2 + c x + d",
        op: "transform",
        settings: { options: { method: "정리(collect)", target: "x" } },
      },
      {
        label: "부분분수 분해(apart)",
        source: "\\frac{1}{x^2-1}",
        op: "transform",
        settings: { options: { method: "부분분수(apart)", target: "x" } },
      },
      {
        label: "실수 전체에서 비동치 판정",
        source: "\\sqrt{x^2}=x",
        op: "verify",
        note: "반례가 존재하므로 비동치로 판정합니다.",
      },
      {
        label: "x≥0 가정 아래 동치 판정",
        source: "\\sqrt{x^2}=x",
        op: "verify",
        settings: { assume: "x>=0" },
      },
    ],
    takeaway:
      "/verify는 '동치', '비동치(반례 확인)', '판정 불가' 세 상태를 구분해 보여주므로 손풀이 검산에 유용합니다.",
  },
  {
    id: "basic-plot-data",
    section: "basics",
    title: "9. 그래프, 불연속 분리와 관측점 비교",
    summary:
      "점근선에서 곡선을 끊어 그리고, 약분으로 빠진 점은 빈 원으로 표시합니다. 관측점을 같은 축에 겹쳐 매개변수 슬라이더로 맞출 수 있습니다.",
    tags: ["/plot", "불연속", "자료점", "슬라이더"],
    steps: [
      {
        label: "1/x와 자료점 (1,1)",
        source: "1/x",
        op: "plot",
        settings: {
          vars: ["x"],
          xmin: "-2",
          xmax: "2",
          data: "1 1",
        },
        note: "x=0에서 두 곡선 경로로 분리해 세로선이 생기지 않습니다.",
      },
      {
        label: "슬라이더와 네 관측점",
        source: "a x+1",
        op: "plot",
        settings: {
          vars: ["x"],
          xmin: "0",
          xmax: "4",
          data: "0 1\n1 3\n2 5\n3 7",
          sliders: { a: { min: "0", max: "3", step: "1/2", current: "2" } },
        },
        note: "a=2에서 모든 관측점 (0,1), (1,3), (2,5), (3,7)이 직선 위에 놓입니다.",
      },
    ],
    takeaway:
      "관측점은 한 줄에 한 점씩 공백·쉼표·탭으로 구분한 두 열로 붙여 넣습니다. 저장 후 다시 열어도 슬라이더 값과 자료점이 복원됩니다.",
  },
  {
    id: "basic-define-sweep",
    section: "basics",
    title: "10. 사용자 함수 정의와 매개변수 반복 표",
    summary:
      "자주 쓰는 식을 함수 셀(/define)로 정의해 이후 셀에서 호출·미분할 수 있고, 반복 표(/sweep)로 여러 값의 결과를 한 번에 비교할 수 있습니다.",
    tags: ["/define", "/sweep", "셀 연결"],
    steps: [
      {
        label: "함수 정의",
        source: "f(x)=x^2+1",
        op: "define",
      },
      {
        label: "정의한 함수 호출",
        source: "f(3)",
        op: "exact",
        usesDefine: 0,
      },
      {
        label: "함수 미분",
        source: "f(y)",
        op: "diff",
        usesDefine: 0,
        settings: { vars: ["y"], order: 1 },
      },
      {
        label: "구간 반복 표",
        source: "1/x",
        op: "sweep",
        settings: {
          vars: ["x"],
          options: {
            sequence: "구간",
            start: "-1",
            stop: "1",
            step: "1/2",
          },
        },
        note: "x=0의 미정의 행 양쪽은 선으로 잇지 않습니다.",
      },
    ],
    takeaway:
      "정의 셀을 수정하고 '변경된 셀 재계산'을 누르면 해당 함수를 참조하는 모든 후속 셀이 의존 순서대로 갱신됩니다.",
  },
  {
    id: "basic-diagnostics",
    section: "basics",
    title: "11. 입력 오류 진단과 표기 주의사항",
    summary:
      "불완전하거나 모호한 수식은 계산 워커를 호출하기 전에 편집기에서 문제 위치와 함께 알려줍니다.",
    tags: ["오류 진단", "문법", "상수"],
    steps: [
      {
        label: "닫히지 않은 분수",
        source: "\\frac{1}{",
        op: "exact",
        expectError: true,
      },
      {
        label: "모호한 나눗셈",
        source: "1/2x",
        op: "exact",
        expectError: true,
      },
      {
        label: "미지원 함수 이름",
        source: "cot(A)",
        op: "exact",
        expectError: true,
      },
      {
        label: "수정 예시 · 상수 활용",
        source: "\\sin(\\pi)+\\ln(\\mathrm{e})",
        op: "exact",
        note: "π는 원주율, e(\\mathrm{e})는 자연상수입니다. 변수 e와 구분하려면 상수 팔레트를 쓰세요.",
      },
    ],
    takeaway:
      "일반 변수는 ax, x(y+1)처럼 곱셈을 생략할 수 있지만 두 글자 이상 이름 뒤 괄호는 함수로 검사합니다. 곱셈은 *를 넣으세요.",
  },
  {
    id: "basic-evaluate-hold",
    section: "basics",
    title: "12. 보류(Hold)와 명시적 평가, 저장·내보내기",
    summary:
      "중간 식의 계산을 잠시 멈추려면 Hold로 감싸고, 원할 때 /evaluate로 전개합니다. 작업 문서는 .gaonsem.json·Markdown·코드로 내보낼 수 있습니다.",
    tags: ["/evaluate", "Hold", "내보내기"],
    steps: [
      {
        label: "평가 보류",
        source: "\\operatorname{Hold}(2+3)",
        op: "exact",
        note: "정확히 계산(/exact)에서는 Hold 래퍼를 유지한 ‘보류됨’ 상태로 표시하고, 아래 /evaluate에서 래퍼를 해제합니다.",
      },
      {
        label: "명시적 평가",
        source: "\\operatorname{Hold}(2+3)",
        op: "evaluate",
      },
      {
        label: "유한 합 전개",
        source: "\\sum_{i=1}^{3} x_i",
        op: "evaluate",
      },
    ],
    takeaway:
      "Shift+Enter로 현재 셀을 실행하고, '저장'으로 .gaonsem.json을 내려받습니다. '내보내기'에서는 중간 식·가정 요약 포함 여부와 Python/R/Julia 코드를 선택할 수 있습니다.",
  },
];

// ============================================================
// Part 2A: 고급 수학 사례 (10 cases)
// ============================================================
export const MATH_CASES: CaseSpec[] = [
  {
    id: "math-quadratic-full",
    section: "math",
    title: "일반 이차방정식 판별식 완전 분기",
    summary:
      "계수 a, b, c가 모두 기호일 때 최고차항 퇴화(a=0)와 판별식 부호에 따른 6개 분기를 빠짐없이 나눕니다.",
    tags: ["/solve", "판별식", "조건 분기"],
    steps: [
      {
        source: "a x^2 + b x + c = 0",
        op: "solve",
        settings: { vars: ["x"] },
      },
    ],
    takeaway:
      "여섯 분기가 전체 실수 매개변수 공간 (a,b,c)∈ℝ³을 서로 겹치지 않게 덮습니다.",
  },
  {
    id: "math-reduce-quantifier",
    section: "math",
    title: "한정사 제거와 매개변수 해석 (/reduce)",
    summary:
      "실수 2차 이하 다항식 조건에 대해 '해가 존재할 조건(∃)'과 '항상 성립할 조건(∀)'을 매개변수 부등식으로 환원합니다.",
    tags: ["/reduce", "한정사 제거", "판별식"],
    steps: [
      {
        label: "∃x: x²+ax+b=0",
        source: "x^2+a x+b=0",
        op: "reduce",
        settings: { vars: ["x"], options: { quantifier: "∃" } },
      },
      {
        label: "∀x: x²+ax+b≥0",
        source: "x^2+a x+b>=0",
        op: "reduce",
        settings: { vars: ["x"], options: { quantifier: "∀" } },
      },
      {
        label: "퇴화 분기 포함 ∃x: ax²+bx+c=0",
        source: "a x^2+b x+c=0",
        op: "reduce",
        settings: { vars: ["x"], options: { quantifier: "∃" } },
      },
    ],
    takeaway:
      "3차 이상 다항식이나 비다항 조건은 추측으로 결론짓지 않고 '미해결'로 남깁니다.",
  },
  {
    id: "math-limits-singular-integrals",
    section: "math",
    title: "극한, 특이 적분, 코시 주값과 수치 적분",
    summary:
      "불연속점에서의 양쪽 극한, 발산하는 이상적분과 코시 주값, 초등함수로 닫히지 않는 가우스 적분의 수치 평가를 비교합니다.",
    tags: ["/limit", "/integrate", "/definite", "코시 주값"],
    steps: [
      {
        label: "sinc 극한",
        source: "\\frac{\\sin(x)}{x}",
        op: "limit",
        settings: { vars: ["x"], options: { point: "0", side: "양쪽" } },
      },
      {
        label: "1/x 부정적분",
        source: "1/x",
        op: "integrate",
        settings: { vars: ["x"] },
        note: "음수·양수 구간이 분리되어 독립적인 적분상수가 붙습니다.",
      },
      {
        label: "1/x 정적분 [−1,1] · 일반",
        source: "1/x",
        op: "definite",
        settings: {
          vars: ["x"],
          options: { lower: "-1", upper: "1", method: "일반" },
        },
      },
      {
        label: "1/x 정적분 [−1,1] · 코시 주값",
        source: "1/x",
        op: "definite",
        settings: {
          vars: ["x"],
          options: { lower: "-1", upper: "1", method: "코시 주값" },
        },
      },
      {
        label: "가우스 적분 수치 평가",
        source: "\\exp(-x^2)",
        op: "definite",
        settings: {
          vars: ["x"],
          options: {
            lower: "0",
            upper: "1",
            method: "수치",
            tolerance: "10^(-12)",
            budget: "10000",
          },
        },
      },
    ],
    takeaway:
      "일반 이상적분이 발산하더라도 코시 주값을 별도로 요청하면 대칭 극한값 0을 명시적으로 구분해 돌려줍니다.",
  },
  {
    id: "math-taylor-series",
    section: "math",
    title: "테일러 전개와 무한급수 수렴 판정",
    summary:
      "로그함수의 매클로린 다항식을 계산해 x=1에서 근사값 47/60을 확인하고, 원함수의 정적분 및 무한급수 수렴 조건을 함께 살펴봅니다.",
    tags: ["/taylor", "/definite", "/sum", "수렴"],
    steps: [
      {
        label: "ln(1+x) 5차 전개",
        source: "\\ln(1+x)",
        op: "taylor",
        settings: {
          vars: ["x"],
          options: {
            center: "0",
            degree: "5",
            comparison: "구간 지정",
            left: "0",
            right: "1",
          },
        },
      },
      {
        label: "원함수 정적분",
        source: "\\ln(1+x)",
        op: "definite",
        settings: { vars: ["x"], options: { lower: "0", upper: "1" } },
      },
      {
        label: "거듭제곱 급수 수렴 조건",
        source: "x^k/k",
        op: "sum",
        settings: { vars: ["k"], options: { start: "1", stop: "∞" } },
      },
      {
        label: "바젤 문제",
        source: "1/k^2",
        op: "sum",
        settings: { vars: ["k"], options: { start: "1", stop: "∞" } },
      },
    ],
    takeaway:
      "테일러 결과의 나머지 O(x⁶)는 표시하되 후속 대입에는 다항식 부분만 재사용되며, 원함수의 실수 정의역 x>−1 밖에서는 비교 그래프를 생략합니다.",
  },
  {
    id: "math-region-multiple",
    section: "math",
    title: "부등식 영역 풀이와 반복 적분",
    summary:
      "선형 부등식 계의 영역을 계산하고, 그 경계를 반복 적분의 상·하한으로 연결해 넓이와 질량 적분을 구합니다.",
    tags: ["/inequality", "/multiple", "다중적분"],
    steps: [
      {
        label: "삼각형 영역",
        source: "x>=0\ny>=0\nx+y<=1",
        op: "inequality",
        settings: { vars: ["x", "y"] },
      },
      {
        label: "이중적분 · 넓이",
        source: "1",
        op: "multiple",
        settings: {
          vars: ["y", "x"],
          options: {
            dimension: "이중",
            axis0: "y",
            lo0: "0",
            hi0: "1-x",
            axis1: "x",
            lo1: "0",
            hi1: "1",
          },
        },
      },
      {
        label: "밀도 xy 적분",
        source: "x*y",
        op: "multiple",
        settings: {
          vars: ["y", "x"],
          options: {
            dimension: "이중",
            axis0: "y",
            lo0: "0",
            hi0: "1-x",
            axis1: "x",
            lo1: "0",
            hi1: "1",
          },
        },
      },
    ],
    takeaway:
      "반복 적분은 안쪽 변수(1차)부터 지정하며, 적분 경계에 이미 적분한 변수를 쓸 수 없도록 자동 검사합니다.",
  },
  {
    id: "math-special-implicit",
    section: "math",
    title: "특수함수 미적분과 음함수 미분",
    summary:
      "통계·최적화에서 자주 쓰는 감마·로그감마·디감마·트리감마·베타·오차함수를 기호로 다루고, 음함수의 도함수를 정의 조건과 함께 구합니다.",
    tags: ["특수함수", "/implicit", "음함수 미분"],
    steps: [
      {
        label: "loggamma 도함수 (디감마)",
        source: "\\operatorname{loggamma}(a)",
        op: "diff",
        settings: { vars: ["a"], order: 1 },
      },
      {
        label: "digamma 도함수 (트리감마)",
        source: "\\operatorname{digamma}(a)",
        op: "diff",
        settings: { vars: ["a"], order: 1 },
      },
      {
        label: "gamma(5)와 beta(2,3)",
        source: "\\operatorname{gamma}(5)+12\\operatorname{beta}(2,3)",
        op: "exact",
      },
      {
        label: "erf(1) 수치 평가",
        source: "\\operatorname{erf}(1)",
        op: "numeric",
        settings: { digits: 14 },
      },
      {
        label: "단위원 음함수 미분",
        source: "x^2+y^2=1",
        op: "implicit",
        settings: { vars: ["x", "y"] },
      },
    ],
    takeaway:
      "loggamma/digamma/trigamma는 정의역 a>0을 자동으로 추적하며, 음함수 미분은 ∂F/∂y≠0 조건을 함께 첨부합니다.",
  },
  {
    id: "math-complex-eigen",
    section: "math",
    title: "복소수 해석과 복소수 대각화",
    summary:
      "수 체계를 복소수로 전환하면 i를 허수단위로 취급하고, 실수에서 대각화할 수 없는 회전행렬을 복소 고유값과 P, D로 분해합니다.",
    tags: ["/complex", "/eigen", "복소수"],
    steps: [
      {
        label: "직교형 분석",
        source: "3+4i",
        op: "complex",
        settings: { system: "complex", options: { form: "직교형" } },
      },
      {
        label: "극형식",
        source: "3+4i",
        op: "complex",
        settings: { system: "complex", options: { form: "극형식" } },
      },
      {
        label: "회전행렬 실수 모드",
        source: "[0,-1;1,0]",
        op: "eigen",
        settings: { system: "real" },
      },
      {
        label: "회전행렬 복소수 모드",
        source: "[0,-1;1,0]",
        op: "eigen",
        settings: { system: "complex" },
      },
    ],
    takeaway:
      "복소수 모드에서 i는 허수단위이며 변수로 쓰려면 i_1을 사용하세요. 대소 비교 가정은 실수 전용입니다.",
  },
  {
    id: "math-linear-algebra-suite",
    section: "math",
    title: "기호 랭크 분기, 기저, QR·SVD 분해",
    summary:
      "매개변수가 있는 행렬의 조건별 랭크, 계수-퇴화차수 정리, QR 기반 최소제곱, 특이행렬의 SVD 최소노름해를 한 흐름으로 확인합니다.",
    tags: ["/matrix", "/basis", "/decompose", "/svd", "선형대수"],
    steps: [
      {
        label: "매개변수 랭크 분기",
        source: "[a,0;0,1]",
        op: "matrix",
      },
      {
        label: "기저와 영공간 차원",
        source: "[1,2,3;2,4,6]",
        op: "basis",
      },
      {
        label: "QR 최소제곱 해",
        source: "[1,0;1,1;1,2]",
        op: "decompose",
        settings: { options: { factorization: "QR", rhs: "[1;2;3]" } },
      },
      {
        label: "SVD 최소노름해",
        source: "[1,1;1,1]",
        op: "svd",
        settings: { options: { cutoff: "10^(-12)", rhs: "[2;2]" } },
      },
    ],
    takeaway:
      "열 순위가 부족한 계에서도 SVD는 상대 절단 기준 아래의 특이값을 구분해 최소노름해를 계산합니다.",
  },
  {
    id: "math-matrix-calculus",
    section: "math",
    title: "추상 행렬·벡터 미적분과 전미분",
    summary:
      "기호 차원(n, m, p)과 대칭·양의 정부호·가역 가정을 선언하고 곱의 순서와 전치를 유지한 채 그래디언트·야코비안·전미분을 계산합니다.",
    tags: ["/gradient", "/jacobian", "/differential", "행렬 미분"],
    steps: [
      {
        label: "비대칭 이차형식 그래디언트",
        source: "x^T A x",
        op: "gradient",
        settings: {
          vars: ["x"],
          table: {
            x: vec("n", "[1;2]"),
            A: mat("n", "n", "[1,2;0,3]"),
          },
        },
        note: "대칭 가정이 없으면 (A+Aᵀ)x로 유지되어 지정값에서 (6,14)ᵀ가 됩니다.",
      },
      {
        label: "선형 사상의 야코비안",
        source: "A x + b",
        op: "jacobian",
        settings: {
          vars: ["x"],
          table: { A: mat("m", "n"), x: vec("n"), b: vec("m") },
        },
      },
      {
        label: "프로베니우스 노름 제곱",
        source: "\\|X\\|_F^2",
        op: "gradient",
        settings: { vars: ["X"], table: { X: mat("m", "n") } },
      },
      {
        label: "logdet(A) 전미분",
        source: "logdet(A)",
        op: "differential",
        settings: {
          vars: ["A"],
          table: { A: mat("n", "n", "", { symmetric: true, pd: true }) },
        },
      },
      {
        label: "inv(A) 전미분",
        source: "inv(A)",
        op: "differential",
        settings: {
          vars: ["A"],
          table: { A: mat("n", "n", "", { invertible: true }) },
        },
      },
    ],
    takeaway:
      "행렬 미분은 df = tr((∇_X f)ᵀ dX) 규약을 따르며, 곱셈의 안쪽 차원이 어긋나면 계산 전에 정확한 위치와 차원을 알립니다.",
  },
  {
    id: "math-symbolic-sums-capture",
    section: "math",
    title: "기호 합 미분과 변수 포획 방지 치환",
    summary:
      "상한이 기호 n인 합을 전개하지 않고 그대로 미분하며, 대입값이 바인딩 변수와 충돌하면 자동으로 이름을 바꿔 변수 포획을 방지합니다.",
    tags: ["/substitute", "/diff", "기호 합", "변수 포획"],
    steps: [
      {
        label: "변수 포획 방지 (a=i 대입)",
        source: "\\sum_{i=1}^{n}(i+a)",
        op: "substitute",
        settings: { bindings: "a=i" },
        note: "합의 인덱스 i를 i₁로 바꿔 자유변수 i와 충돌하지 않습니다.",
      },
      {
        label: "기호 합 미분 (로지스틱 로그우도)",
        source: "\\sum_{i=1}^{n}(y_i x_i b - \\ln(1+\\exp(x_i b)))",
        op: "diff",
        settings: { vars: ["b"], order: 1 },
      },
    ],
    takeaway:
      "합·곱 기호와 미정의 기호 함수를 함께 조합해 일반 통계 모형의 스코어·도함수를 손실 없이 유도할 수 있습니다.",
  },
];

// ============================================================
// Part 2B: 공학·물리·제어 사례 (8 cases)
// ============================================================
export const ENGINEERING_CASES: CaseSpec[] = [
  {
    id: "eng-damped-oscillator",
    section: "engineering",
    title: "감쇠 조화진동자 해석해와 수치 검산",
    summary:
      "2계 상수계수 미분방정식의 정확한 해석해를 구하고, 1계 상태공간계로 바꾼 수치해(허용오차 10⁻⁹)를 행렬지수 기호해와 표본별로 비교합니다.",
    tags: ["/ode", "/ivp", "감쇠진동"],
    steps: [
      {
        label: "해석해 (/ode)",
        source: "y''+2y'+5y=0",
        op: "ode",
        settings: {
          options: { time: "t", states: "y", boundary: "y(0)=1, y'(0)=-1" },
        },
      },
      {
        label: "초기값 수치해·기호해 비교 (/ivp)",
        source: "y'=v\nv'=-5y-2v",
        op: "ivp",
        settings: {
          options: {
            reference: "선형 동차계",
            time: "t",
            states: "y,v",
            boundary: "y(0)=1, v(0)=0",
            end: "5",
            tol: "10^(-9)",
            samples: "100",
          },
        },
      },
    ],
    takeaway:
      "감쇠진동의 기호해 비교는 표본 시각별 절대 차이를 검증합니다(과목별 예제 '공학 · 감쇠진동' 문서에서 초기 변위를 바로 바꿀 수 있습니다).",
  },
  {
    id: "eng-phase-portrait",
    section: "engineering",
    title: "위상평면, 평형점과 안정성 분류",
    summary:
      "선형·비선형 자율계의 방향장과 궤적을 그리고 야코비안 고유값으로 평형점을 분석합니다. 순허수 고유값만으로 점근 안정성을 단정하지 않습니다.",
    tags: ["/phase", "위상도", "안정성"],
    steps: [
      {
        label: "조화진동자 (중심)",
        source: "x'=y\ny'=-x",
        op: "phase",
        settings: {
          options: {
            states: "x,y",
            equilibrium: "[0;0]",
            paths: "[1,-1;1,0]",
            duration: "2π",
            bounds: "[-2,2;-2,2]",
          },
        },
      },
      {
        label: "안장점 (Saddle)",
        source: "x'=y\ny'=x",
        op: "phase",
        settings: {
          options: {
            states: "x,y",
            equilibrium: "[0;0]",
            paths: "[1,-1;0,0]",
            duration: "1",
            bounds: "[-2,2;-2,2]",
          },
        },
      },
    ],
    takeaway:
      "평형점 칸을 비우면 자동으로 평형점을 탐색하며, 각 초기점(열 벡터)에서의 궤적 곡선과 방향장 화살표를 함께 반환합니다.",
  },
  {
    id: "eng-laplace-ivp",
    section: "engineering",
    title: "라플라스 변환, 수렴 반평면과 초기값 문제",
    summary:
      "단측 라플라스 변환의 수렴 영역(ROC)을 함께 계산하고, 역변환과 원점 초기값 문제를 한 명령에서 바로 검산합니다.",
    tags: ["/laplace", "수렴 반평면", "제어"],
    steps: [
      {
        label: "순변환",
        source: "\\exp(-2t)",
        op: "laplace",
        settings: {
          options: { direction: "순변환", time: "t", image: "s" },
        },
      },
      {
        label: "역변환",
        source: "\\frac{1}{s^2+4}",
        op: "laplace",
        settings: {
          options: { direction: "역변환", time: "t", image: "s" },
        },
      },
      {
        label: "초기값 문제",
        source: "y'+2y=0",
        op: "laplace",
        settings: {
          options: {
            direction: "초기값 문제",
            time: "t",
            image: "s",
            states: "y",
            boundary: "y(0)=3",
          },
        },
      },
    ],
    takeaway:
      "인과적 역변환(t≥0)과 초기 조건 잔차 0 확인을 한 번에 제공하므로 회로·진동 응답 해석에 편리합니다.",
  },
  {
    id: "eng-fourier-analysis",
    section: "engineering",
    title: "푸리에 급수와 연속 각주파수 변환",
    summary:
      "주기신호의 실수 푸리에 급수 계수와 부분합을 구하고, 비주기 신호의 연속 각주파수 변환 및 역변환을 쌍으로 검산합니다.",
    tags: ["/fourier", "푸리에 급수", "푸리에 변환"],
    steps: [
      {
        label: "실수 푸리에 급수 (톱니파 t)",
        source: "t",
        op: "fourier",
        settings: {
          options: {
            analysis: "실수 급수",
            time: "t",
            period: "2π",
            harmonics: "5",
          },
        },
      },
      {
        label: "각주파수 변환",
        source: "\\exp(-|t|)",
        op: "fourier",
        settings: {
          options: { analysis: "각주파수 변환", time: "t", image: "w" },
        },
      },
      {
        label: "각주파수 역변환",
        source: "\\frac{2}{1+w^2}",
        op: "fourier",
        settings: {
          options: { analysis: "각주파수 역변환", time: "t", image: "w" },
        },
      },
    ],
    takeaway:
      "역변환에서는 양쪽 반축(t<0, t>0)에서 원식과 일치하는지 확인해 절댓값 구조를 검증합니다.",
  },
  {
    id: "eng-dft-spectrum",
    section: "engineering",
    title: "이산 푸리에 변환(DFT)과 주파수 스펙트럼",
    summary:
      "균일 표본 신호에서 단측 진폭·위상 스펙트럼을 추출하고, 역변환 복원 오차로 계산 정확도를 확인합니다.",
    tags: ["/dft", "FFT/스펙트럼", "신호처리"],
    steps: [
      {
        label: "8 Hz 표본 · 1 Hz 코사인 검출",
        source: "[1,sqrt(2)/2,0,-sqrt(2)/2,-1,-sqrt(2)/2,0,sqrt(2)/2]",
        op: "dft",
        settings: { options: { rate: "8" } },
      },
    ],
    takeaway:
      "표본률(Hz)을 지정하면 주파수 축이 Hz 단위로 환산되며, 1 Hz 성분 진폭이 정확히 1로 검출됩니다.",
  },
  {
    id: "eng-control-bode",
    section: "engineering",
    title: "전달함수·상태공간 극점, 계단 응답과 보드 선도",
    summary:
      "전달함수 G(s)와 상태공간(A,B,C,D) 두 표현 모두에서 극점·안정성, 단위 계단 응답, 지정 주파수에서의 이득(dB)·위상(°)을 계산합니다.",
    tags: ["/control", "보드 선도", "상태공간"],
    steps: [
      {
        label: "1차 지연 전달함수",
        source: "\\frac{1}{s+1}",
        op: "control",
        settings: {
          options: {
            representation: "전달함수 G(s)",
            duration: "5",
            omega: "1",
          },
        },
      },
      {
        label: "동일한 상태공간 표현",
        source: "[-1]",
        op: "control",
        settings: {
          options: {
            representation: "상태행렬 A",
            B: "[1]",
            C: "[1]",
            D: "0",
            duration: "5",
            omega: "1",
          },
        },
      },
    ],
    takeaway:
      "ω=1 rad/s에서 차단주파수 이득 약 −3.0103 dB와 위상 −45°를 두 표현 모두에서 동일하게 확인합니다.",
  },
  {
    id: "eng-heat-equation",
    section: "engineering",
    title: "1차원 열전도 방정식과 격자 수렴성",
    summary:
      "고정 경계 막대의 열확산 방정식을 유한차분으로 풀고, 공간·시간 간격을 절반으로 줄였을 때 최대 오차가 약 1/4로 줄어드는 2차 수렴성을 검증합니다.",
    tags: ["/heat", "편미분방정식", "유한차분"],
    steps: [
      {
        label: "거친 격자 (Δx=0.04, Δt=0.0004)",
        source: "\\sin(\\pi x)",
        op: "heat",
        settings: {
          options: {
            length: "1",
            diffusivity: "1",
            left: "0",
            right: "0",
            duration: "0.1",
            dx: "0.04",
            dt: "0.0004",
          },
        },
      },
      {
        label: "조밀한 격자 (Δx=0.02, Δt=0.0001)",
        source: "\\sin(\\pi x)",
        op: "heat",
        settings: {
          options: {
            length: "1",
            diffusivity: "1",
            left: "0",
            right: "0",
            duration: "0.1",
            dx: "0.02",
            dt: "0.0001",
          },
        },
      },
    ],
    takeaway:
      "브라우저에서는 시간 슬라이더와 시공간 열지도를 제공하며, 저장 시 선택한 시각 프레임도 함께 복원됩니다.",
  },
  {
    id: "eng-root-surface",
    section: "engineering",
    title: "비선형 근 찾기(/root)와 3차원 곡면·단면",
    summary:
      "기호해가 없는 방정식을 구간법 또는 다변수 초깃값법으로 수치 해결하고, 이변수 목적 함수의 곡면과 고정 단면을 탐색합니다.",
    tags: ["/root", "/surface", "수치해석"],
    steps: [
      {
        label: "cos(x)=x · 구간법 [0,1]",
        source: "\\cos(x)=x",
        op: "root",
        settings: {
          vars: ["x"],
          options: {
            search: "구간",
            left: "0",
            right: "1",
            accuracy: "14",
            iterations: "100",
          },
        },
      },
      {
        label: "sin(x)=x/2 · 양의 근 탐색",
        source: "\\sin(x)=x/2",
        op: "root",
        settings: {
          vars: ["x"],
          options: {
            search: "구간",
            left: "1",
            right: "3",
            accuracy: "14",
            iterations: "100",
          },
        },
      },
      {
        label: "연립 비선형 방정식 (초깃값)",
        source: "x^2+y^2=1\nx=y",
        op: "root",
        settings: {
          vars: ["x", "y"],
          options: {
            search: "초깃값",
            seed: "[0.7;0.7]",
            accuracy: "14",
            iterations: "100",
          },
        },
      },
      {
        label: "포물면 곡면과 높이 1 등고선",
        source: "x^2+y^2",
        op: "surface",
        settings: {
          vars: ["x", "y"],
          options: { bounds: "[-2,2;-2,2]", resolution: "20", levels: "[1]" },
        },
      },
    ],
    takeaway:
      "앞서 기초 시연 7번에서 미해결로 남았던 sin(x)=x/2의 양의 실근도 부호 변화 구간 [1,3]을 지정해 14자리까지 정밀하게 찾을 수 있습니다.",
  },
];

// ============================================================
// Part 2C: 경제학·계량경제학·통계·최적화 사례 (10 cases)
// ============================================================
export const ECONOMICS_CASES: CaseSpec[] = [
  {
    id: "econ-cobb-douglas",
    section: "economics",
    title: "코브–더글라스 효용극대화와 라그랑주 승수",
    summary:
      "기호 소득·가격·선호 비중 아래에서 예산제약 효용극대화 문제를 풀어 마셜리안 수요함수와 소득의 한계효용(승수 1/m)을 유도합니다.",
    tags: ["/maximize", "미시경제학", "승수"],
    steps: [
      {
        label: "효용극대화",
        source: "a\\ln(x)+(1-a)\\ln(y)",
        op: "maximize",
        settings: {
          vars: ["x", "y"],
          constraints: "p x+q y<=m",
          assume: "p>0, q>0, m>0, 0<a<1",
        },
      },
    ],
    takeaway:
      "소득의 한계효용 λ=1/m이 간접효용의 소득 미분과 정확히 일치함을 포락선 정리로 확인할 수 있습니다.",
  },
  {
    id: "econ-elasticity-contour",
    section: "economics",
    title: "예산선·무차별곡선 접점과 자기 가격탄력성",
    summary:
      "수요함수의 가격 편미분으로부터 자기 가격탄력성을 정확히 계산하고, 등고선 명령으로 예산선과 무차별곡선의 접점을 겹쳐 봅니다.",
    tags: ["/statics", "/contour", "탄력성"],
    steps: [
      {
        label: "로그효용 수요극대화",
        source: "\\ln(x)+\\ln(y)",
        op: "maximize",
        settings: {
          vars: ["x", "y"],
          constraints: "p*x+y<=m, x>0, y>0",
          assume: "p>0, m>0",
        },
      },
      {
        label: "자기 가격탄력성",
        source: "m/(2*p)",
        op: "statics",
        follow: { step: 0, row: 0, value: 0 },
        settings: { vars: ["p"] },
      },
      {
        label: "m=12, p=2 접점 시각화",
        source: "2x+y=12\nx*y=18",
        op: "contour",
        settings: {
          vars: ["x", "y"],
          options: {
            bounds: "[0,10;0,20]",
            resolution: "24",
            levels: "",
            marker: "[3;6]",
          },
        },
      },
    ],
    takeaway:
      "소득 12→16, 가격 2→4로 바꾸면 소비점은 (3,6)→(2,8)로 이동하지만 로그효용의 자기 가격탄력성은 항상 −1입니다.",
  },
  {
    id: "econ-recurrence-dynamics",
    section: "economics",
    title: "차분방정식 동학과 고정점 미분 판정",
    summary:
      "선형 동학 경로의 정상상태 수렴을 시뮬레이션하고, 원점에서 기울기가 발산하는 비선형 사상 √x의 고정점 판정 한계를 확인합니다.",
    tags: ["/recurrence", "거시동학", "고정점"],
    steps: [
      {
        label: "선형 수렴 경로",
        source: "x/2+1",
        op: "recurrence",
        settings: {
          options: { state: "x", initial: "0", periods: "10" },
        },
      },
      {
        label: "비선형 사상 √x 고정점",
        source: "\\sqrt{x}",
        op: "recurrence",
        settings: {
          options: { state: "x", initial: "0", periods: "5" },
        },
        note: "고정점 x=0에서는 도함수가 정의되지 않으므로 '미분 불능'을 표시합니다.",
      },
    ],
    takeaway:
      "브라우저의 결과 표에서 행의 첫 열을 누르면 경로 그래프에서 해당 시점의 위치를 바로 선택해 볼 수 있습니다.",
  },
  {
    id: "econ-bellman",
    section: "economics",
    title: "벨만 방정식: 유한기간과 할인 무한기간 가치",
    summary:
      "유한기간 역진 귀납과 할인 무한기간 가치 반복을 모두 지원해 최적 가치함수와 정책을 비교합니다.",
    tags: ["/bellman", "동태계획법", "MDP"],
    steps: [
      {
        label: "유한기간 (3기)",
        source: "[2]",
        op: "bellman",
        settings: {
          options: {
            mode: "유한기간",
            transition: "[1]",
            discount: "1/2",
            periods: "3",
          },
        },
      },
      {
        label: "할인 무한기간",
        source: "[2]",
        op: "bellman",
        settings: {
          options: {
            mode: "할인 무한기간",
            transition: "[1]",
            discount: "1/2",
            tol: "10^(-12)",
            iterations: "500",
          },
        },
      },
    ],
    takeaway:
      "보상 2, 할인율 1/2에서 3기 가치는 2+1+1/2=7/2이고 무한기간 가치는 2/(1−1/2)=4로 수렴합니다.",
  },
  {
    id: "econ-constrained-opt-kkt",
    section: "economics",
    title: "열린 경계, 선형계획, 등식 제약과 KKT 조건",
    summary:
      "하한(미도달)과 최솟값(도달), 유일해와 최적 선분, KKT 1차 필요조건과 충분조건의 차이를 명확하게 구별합니다.",
    tags: ["/minimize", "/maximize", "/kkt", "최적화"],
    steps: [
      {
        label: "열린 구간 · 미도달 하한",
        source: "(x-2)^2",
        op: "minimize",
        settings: { vars: ["x"], constraints: "0<x<1" },
      },
      {
        label: "반열린 구간 · 최소점 도달",
        source: "(x-2)^2",
        op: "minimize",
        settings: { vars: ["x"], constraints: "0<x<=1" },
      },
      {
        label: "등식 제약 이차식",
        source: "x^2+y^2",
        op: "minimize",
        settings: { vars: ["x", "y"], constraints: "x+y=1" },
      },
      {
        label: "선형계획 · 최적 선분",
        source: "x+y",
        op: "maximize",
        settings: {
          vars: ["x", "y"],
          constraints: "x>=0, y>=0, x+y<=1",
        },
      },
      {
        label: "KKT 1차 필요조건",
        source: "x^2+y^2",
        op: "kkt",
        settings: {
          vars: ["x", "y"],
          constraints: "x+y>=1",
        },
      },
    ],
    takeaway:
      "열린 구간에서는 '최소점 대입'을 제공하지 않으며, /kkt는 정상성·쌍대 부호·상보여유와 함께 전역성 미보장 안내를 표시합니다.",
  },
  {
    id: "econ-ridge-collinear",
    section: "economics",
    title: "다중공선성 릿지 회귀와 벌점 λ→0 경계",
    summary:
      "같은 열이 두 개인 설계행렬에서 벌점 λ>0이면 유일한 전역 최소해가 되고, λ=0이면 열 순위 부족으로 무한히 많은 해집합이 생깁니다.",
    tags: ["/minimize", "릿지", "다중공선성"],
    steps: [
      {
        label: "기호 릿지 최소화",
        source: "\\|Xw-y\\|_2^2+\\lambda\\|w\\|_2^2",
        op: "minimize",
        settings: {
          vars: ["w"],
          assume: "\\lambda>=0",
          table: {
            X: mat("2", "2", "[1,1;2,2]"),
            y: vec("2", "[2;4]"),
            w: vec("2"),
          },
        },
      },
      {
        label: "λ=10 대입 검산",
        source: "",
        op: "substitute",
        follow: { step: 0, row: 0, value: 0 },
        settings: { bindings: "\\lambda=10" },
        note: "w=(1/2, 1/2)ᵀ, 잔차 제곱합 5, 벌점 5, 목적값 10을 확인합니다.",
      },
    ],
    takeaway:
      "일반 기호 OLS에서도 X에 'full rank'를 선언하면 유일한 최소해 조건을 함께 안내합니다.",
  },
  {
    id: "econ-ols-hc1",
    section: "economics",
    title: "선형회귀(OLS)와 HC1 이분산 강건 표준오차",
    summary:
      "관측 자료로부터 절편·기울기·잔차·잔차 제곱합을 정확한 유리수로 계산하고, 고전적 공분산과 HC1 강건 공분산을 비교합니다.",
    tags: ["/ols", "계량경제학", "HC1"],
    steps: [
      {
        label: "고전적 표준오차",
        source: "[0,1;1,2;2,4]",
        op: "ols",
        settings: {
          options: {
            intercept: "포함",
            covariance: "고전적",
            alpha: "0.05",
          },
        },
      },
      {
        label: "HC1 강건 표준오차",
        source: "[0,1;1,2;2,4]",
        op: "ols",
        settings: {
          options: {
            intercept: "포함",
            covariance: "HC1",
            alpha: "0.05",
          },
        },
      },
      {
        label: "마지막 관측값 수정 (2,4 → 2,5)",
        source: "[0,1;1,2;2,5]",
        op: "ols",
        settings: {
          options: {
            intercept: "포함",
            covariance: "고전적",
            alpha: "0.05",
          },
        },
      },
    ],
    takeaway:
      "마지막 행을 2,4에서 2,5로 바꾸면 기울기가 3/2→2로, 잔차 제곱합이 1/6→2/3으로 바뀝니다.",
  },
  {
    id: "econ-mle",
    section: "economics",
    title: "최대우도 추정(MLE)과 관측정보·표준오차",
    summary:
      "관측별 로그우도를 합산해 모수 추정치, 점수벡터, 관측정보(음의 헤시안)와 역수 분산을 구합니다.",
    tags: ["/mle", "통계추정", "관측정보"],
    steps: [
      {
        label: "베르누이 MLE",
        source: "[1,0,1,1]",
        op: "mle",
        settings: {
          options: {
            loglik: "x*ln(p)+(1-x)*ln(1-p)",
            parameters: "p",
            method: "기호",
            lo: "0",
            hi: "1",
            edge: "포함",
          },
        },
      },
      {
        label: "지수분포 율 모수 MLE",
        source: "[1,2,3]",
        op: "mle",
        settings: {
          options: {
            loglik: "ln(p)-p*x",
            parameters: "p",
            method: "기호",
            lo: "0",
            hi: "∞",
            edge: "제외",
          },
        },
      },
    ],
    takeaway:
      "베르누이 자료 [1,0,1,1]의 추정치는 3/4, 관측정보 역수는 3/64이며 지수분포 자료 [1,2,3]의 율 모수 추정치는 1/2입니다.",
  },
  {
    id: "econ-logistic-derivation",
    section: "economics",
    title: "로지스틱 회귀 스코어·헤시안과 완전 분리 반례",
    summary:
      "단일 관측치 로그우도의 1·2차 미분을 유도하고, 합성 자료의 정확한 기울기·헤시안 및 완전 분리 상황에서 유한 MLE가 없는 반례를 확인합니다.",
    tags: ["로지스틱", "/diff", "/gradient", "/hessian", "완전 분리"],
    steps: [
      {
        label: "합성 자료 1 · 기울기 (β=0)",
        source:
          "-\\ln(1+\\exp(b_0))-\\ln(1+\\exp(b_0+b_1))+b_0+b_1-\\ln(1+\\exp(b_0+2b_1))",
        op: "gradient",
        settings: { vars: ["b_0", "b_1"] },
      },
      {
        label: "합성 자료 1 · β=(0,0) 대입",
        source: "",
        op: "substitute",
        follow: { step: 0, row: 0, value: 0 },
        settings: { bindings: "b_0=0, b_1=0" },
        note: "정확한 기울기 (−1/2, −1/2)ᵀ가 나옵니다.",
      },
      {
        label: "합성 자료 1 · 헤시안",
        source:
          "-\\ln(1+\\exp(b_0))-\\ln(1+\\exp(b_0+b_1))+b_0+b_1-\\ln(1+\\exp(b_0+2b_1))",
        op: "hessian",
        settings: { vars: ["b_0", "b_1"] },
      },
      {
        label: "헤시안 β=(0,0) 대입",
        source: "",
        op: "substitute",
        follow: { step: 2, row: 0, value: 0 },
        settings: { bindings: "b_0=0, b_1=0" },
        note: "−1/4 [[3,3],[3,5]]로 음의 정부호임을 확인할 수 있습니다.",
      },
    ],
    takeaway:
      "X의 열이 full column rank이고 헤시안이 음의 정부호여도 완전 분리 자료((1,−1),y=0 및 (1,1),y=1)에서는 비벌점 로그우도가 상한으로만 접근해 유한 MLE가 존재하지 않습니다.",
  },
  {
    id: "econ-prob-stats-test",
    section: "economics",
    title: "확률분포, 기호 적률, 기술통계와 가설검정",
    summary:
      "정확한 이산 질량과 t·정규 분위수, 기호 적률(평균·분산), 표본분산과 모집단 분산, 단일표본 t·정확 이항 검정을 이어서 수행합니다.",
    tags: ["/distribution", "/moments", "/stats", "/test", "통계"],
    steps: [
      {
        label: "이항(3, 1/2) 질량 P(X=2)",
        source: "2",
        op: "distribution",
        settings: {
          options: {
            family: "이항",
            measure: "확률·밀도",
            trials: "3",
            prob: "1/2",
          },
        },
      },
      {
        label: "t(10) 97.5% 분위수",
        source: "0.975",
        op: "distribution",
        settings: {
          options: { family: "t", measure: "분위수", df: "10" },
        },
      },
      {
        label: "베르누이(p) 기호 적률",
        source: "x",
        op: "moments",
        settings: { options: { law: "베르누이", p: "p" } },
      },
      {
        label: "연속 밀도 2x 적률",
        source: "x",
        op: "moments",
        settings: {
          options: { law: "밀도", density: "2x", lo: "0", hi: "1" },
        },
      },
      {
        label: "기술통계",
        source: "[1,2,3]",
        op: "stats",
      },
      {
        label: "정확 이항 검정 (성공 0 / 시행 3)",
        source: "0",
        op: "test",
        settings: {
          options: {
            method: "정확 이항",
            alt: "좌측",
            alpha: "0.05",
            p0: "1/2",
            trials: "3",
          },
        },
      },
    ],
    takeaway:
      "표본분산(n−1)과 모집단 분산(n)을 함께 표시하며, 잔차 자유도가 0이면 계수 검정을 생략합니다.",
  },
];

// ============================================================
// Part 3: 전체 57개 명령어 레퍼런스 (src/model.ts 전체 커버)
// ============================================================
export const COMMAND_REFS: CommandSpec[] = [
  // --- 1. 식 변환과 평가 (9) ---
  {
    op: "exact",
    category: "식 변환과 평가",
    summary: "임의 크기 정수, 유리수, 상수 및 기호식을 반올림 없이 정확하게 계산·정리합니다.",
    inputs: "스칼라·행렬 수식 1개",
    support: "both",
    caveat: "Hold(…)로 감싼 식은 그대로 보류 상태를 유지합니다.",
    example: { source: "2^{100}+1", op: "exact" },
  },
  {
    op: "evaluate",
    category: "식 변환과 평가",
    summary: "보류(Hold) 노드를 해제하고 유한 합·곱·미평가 적분 등을 명시적으로 평가·전개합니다.",
    inputs: "평가할 수식 1개",
    support: "real",
    caveat: "기호 상한이나 미정의 함수가 남으면 '일부 평가됨 · 미평가 잔존'으로 구분합니다.",
    example: { source: "\\sum_{i=1}^{3} x_i", op: "evaluate" },
  },
  {
    op: "transform",
    category: "식 변환과 평가",
    summary: "정리(collect), 계수 추출, 통분, 약분, 부분분수, 삼각·로그·지수 변환 및 부분식 치환을 목적별로 수행합니다.",
    inputs: "수식 1개, 변환 방식, 선택적 대상 변수·부분식 경로",
    support: "real",
    caveat: "약분(cancel) 등 정의역이 변할 수 있는 변환은 원래 조건을 유지합니다.",
    example: {
      source: "\\frac{1}{x^2-1}",
      op: "transform",
      settings: { options: { method: "부분분수(apart)", target: "x" } },
    },
  },
  {
    op: "verify",
    category: "식 변환과 평가",
    summary: "두 식의 동치 여부를 가정과 정의역을 반영해 '동치 / 비동치(반례) / 판정 불가'로 판정합니다.",
    inputs: "좌변 = 우변 형식의 등식 1개",
    support: "real",
    caveat: "미정의 함수 비교는 판정 불가로 남깁니다.",
    example: {
      source: "\\sqrt{x^2}=x",
      op: "verify",
      settings: { assume: "x>=0" },
    },
  },
  {
    op: "simplify",
    category: "식 변환과 평가",
    summary: "원식의 정의역 제한을 수집한 뒤 식을 간결하게 단순화·약분합니다.",
    inputs: "수식 1개",
    support: "both",
    caveat: "약분으로 사라진 분모 조건(예: x≠2)을 분기 조건에 보존합니다.",
    example: { source: "\\frac{x^2-4}{x-2}", op: "simplify" },
  },
  {
    op: "factor",
    category: "식 변환과 평가",
    summary: "다항식·유리식을 인수분해합니다.",
    inputs: "수식 1개",
    support: "both",
    caveat: "분모의 제외 조건이 있으면 함께 유지합니다.",
    example: { source: "x^2-2x+1", op: "factor" },
  },
  {
    op: "expand",
    category: "식 변환과 평가",
    summary: "거듭제곱과 곱을 전개합니다.",
    inputs: "수식 1개",
    support: "both",
    caveat: "고차 다항식은 항이 급격히 늘어 45초 한도에 걸릴 수 있습니다.",
    example: { source: "(x-1)^3", op: "expand" },
  },
  {
    op: "substitute",
    category: "식 변환과 평가",
    summary: "기호에 식이나 값을 동시에 대입하고 기존 정의역·가정 조건을 다시 검사합니다.",
    inputs: "수식 1개, 대입식(예: a=3, b=1)",
    support: "both",
    caveat: "바인딩 변수의 포획을 방지하며, 조건 위반 시 정의되지 않음으로 멈춥니다.",
    example: {
      source: "a x^2 + b",
      op: "substitute",
      settings: { bindings: "a=3, b=1" },
    },
  },
  {
    op: "numeric",
    category: "식 변환과 평가",
    summary: "정확식을 유지한 채 지정한 유효 십진 자릿수로 고정밀 근삿값을 평가합니다.",
    inputs: "수식 1개, 유효 자릿수(1~1000)",
    support: "real",
    caveat: "구간 반올림으로 자릿수를 보장하지 못하거나 근사 입력이면 '정확도 미확인'으로 표시합니다.",
    example: {
      source: "\\sqrt{2}",
      op: "numeric",
      settings: { digits: 30 },
    },
  },

  // --- 2. 방정식과 해집합 (5) ---
  {
    op: "solve",
    category: "방정식과 해집합",
    summary: "단일·연립 방정식을 조건별로 분기해 풀이하고 원식 대입으로 가짜 해를 제외합니다.",
    inputs: "등식 1개 이상(줄바꿈 구분), 풀 변수",
    support: "both",
    caveat: "전체를 덮지 못하면 미해결 범위를 따로 표시하며 공집합과 구분합니다.",
    example: {
      source: "a x = b",
      op: "solve",
      settings: { vars: ["x"] },
    },
  },
  {
    op: "inequality",
    category: "방정식과 해집합",
    summary: "1~다변수 부등식·등식 조건을 만족하는 영역과 구간을 구합니다.",
    inputs: "부등식·등식 1개 이상, 변수 순서",
    support: "real",
    caveat: "실수 영역 전용이며 복잡한 비선형 부등식은 미해결로 남을 수 있습니다.",
    example: {
      source: "x^2-1<=0",
      op: "inequality",
      settings: { vars: ["x"] },
    },
  },
  {
    op: "reduce",
    category: "방정식과 해집합",
    summary: "존재(∃)·전칭(∀) 한정사를 제거해 매개변수 조건으로 해석합니다.",
    inputs: "부등식·등식, 변수, 한정사(∃ 또는 ∀)",
    support: "real",
    caveat: "실수 2차 이하 다항식 조건을 지원하며 3차 이상은 미해결로 남깁니다.",
    example: {
      source: "x^2+a x+b=0",
      op: "reduce",
      settings: { vars: ["x"], options: { quantifier: "∃" } },
    },
  },
  {
    op: "root",
    category: "방정식과 해집합",
    summary: "구간법 또는 초깃값법으로 단일·연립 방정식의 수치 근을 찾습니다.",
    inputs: "식 또는 등식(변수 개수와 동일), 구간 또는 초깃값 벡터",
    support: "real",
    caveat: "수치 근은 정확식이 아닌 근사 결과로 취급하며 목표 자릿수·반복 한도를 받습니다.",
    example: {
      source: "\\cos(x)=x",
      op: "root",
      settings: {
        vars: ["x"],
        options: {
          search: "구간",
          left: "0",
          right: "1",
          accuracy: "14",
          iterations: "100",
        },
      },
    },
  },
  {
    op: "complex",
    category: "방정식과 해집합",
    summary: "복소수의 실수부·허수부·켤레·크기·편각을 직교형 또는 극형식으로 분석합니다.",
    inputs: "복소수 수식 1개 (복소수 범위 필수)",
    support: "complex",
    caveat: "복소수 모드에서만 실행 가능하며 i는 허수단위로 해석됩니다.",
    example: {
      source: "3+4i",
      op: "complex",
      settings: { system: "complex", options: { form: "직교형" } },
    },
  },

  // --- 3. 미적분과 급수 (8) ---
  {
    op: "diff",
    category: "미적분과 급수",
    summary: "스칼라·기호 행렬 변수의 1~50차 도함수 또는 편도함수를 정의 조건과 함께 구합니다.",
    inputs: "수식 1개, 변수 1개, 차수(1~50)",
    support: "real",
    caveat: "절댓값 꺾임점처럼 미분 불가능한 지점은 별도 분기로 분리합니다.",
    example: {
      source: "\\sin(x^2)",
      op: "diff",
      settings: { vars: ["x"], order: 1 },
    },
  },
  {
    op: "implicit",
    category: "미적분과 급수",
    summary: "F(x,y)=0 형태의 음함수에서 ∂F/∂y≠0 조건과 함께 dy/dx를 계산합니다.",
    inputs: "등식 F(x,y)=0 또는 식 F(x,y), 독립·종속변수 2개 순서",
    support: "real",
    caveat: "∂F/∂y가 항등적으로 0이면 음함수 미분 불가로 반환합니다.",
    example: {
      source: "x^2+y^2=1",
      op: "implicit",
      settings: { vars: ["x", "y"] },
    },
  },
  {
    op: "limit",
    category: "미적분과 급수",
    summary: "실수 상수 또는 ±∞로의 양쪽·왼쪽·오른쪽 극한을 계산합니다.",
    inputs: "수식 1개, 변수 1개, 접근점, 방향",
    support: "real",
    caveat: "접근 범위가 정의역 밖이거나 판정 불가이면 미해결로 남깁니다.",
    example: {
      source: "\\frac{\\sin(x)}{x}",
      op: "limit",
      settings: { vars: ["x"], options: { point: "0", side: "양쪽" } },
    },
  },
  {
    op: "integrate",
    category: "미적분과 급수",
    summary: "부정적분을 계산하고 구간이 끊기는 경우 독립 적분상수와 대표식을 제공합니다.",
    inputs: "피적분식 1개, 적분 변수 1개",
    support: "real",
    caveat: "재사용은 상수를 0으로 둔 대표식에 한하며 미평가 적분은 별도로 표시합니다.",
    example: {
      source: "x^2+\\cos(x)",
      op: "integrate",
      settings: { vars: ["x"] },
    },
  },
  {
    op: "definite",
    category: "미적분과 급수",
    summary: "일반 정적분, 코시 주값, 고정밀 수치 적분(오차·평가 횟수 제어)을 수행합니다.",
    inputs: "피적분식, 변수, 하한·상한, 적분 방법",
    support: "real",
    caveat: "수치 적분에서 평가 횟수가 부족하면 수렴 미확인으로 표시합니다.",
    example: {
      source: "\\exp(-x^2)",
      op: "definite",
      settings: {
        vars: ["x"],
        options: {
          lower: "0",
          upper: "1",
          method: "수치",
          tolerance: "10^(-12)",
          budget: "10000",
        },
      },
    },
  },
  {
    op: "multiple",
    category: "미적분과 급수",
    summary: "이중 또는 삼중 반복 적분을 안쪽 변수부터 순서대로 계산합니다.",
    inputs: "피적분식, 차원(이중/삼중), 축별 변수·하한·상한",
    support: "real",
    caveat: "경계에는 현재 변수나 이미 적분한 변수를 쓸 수 없습니다.",
    example: {
      source: "1",
      op: "multiple",
      settings: {
        vars: ["y", "x"],
        options: {
          dimension: "이중",
          axis0: "y",
          lo0: "0",
          hi0: "1-x",
          axis1: "x",
          lo1: "0",
          hi1: "1",
        },
      },
    },
  },
  {
    op: "taylor",
    category: "미적분과 급수",
    summary: "지정 전개점에서 0~30차 테일러 다항식과 나머지 항 O((x−a)ⁿ⁺¹)을 구합니다.",
    inputs: "수식, 변수, 전개점, 최고차수(0~30), 원함수 비교 구간(선택)",
    support: "real",
    caveat: "비교 그래프는 101개 표본으로 실수 정의역 안에서만 생성합니다.",
    example: {
      source: "\\ln(1+x)",
      op: "taylor",
      settings: {
        vars: ["x"],
        options: { center: "0", degree: "3", comparison: "사용 안 함" },
      },
    },
  },
  {
    op: "sum",
    category: "미적분과 급수",
    summary: "유한 합과 무한 급수의 닫힌 식 및 수렴·조건수렴·발산 조건을 판정합니다.",
    inputs: "일반항, 정수 인덱스 변수, 시작 정수, 끝 정수 또는 ∞",
    support: "real",
    caveat: "인덱스 변수에는 외부 가정이나 지정값을 주지 마세요.",
    example: {
      source: "1/k^2",
      op: "sum",
      settings: { vars: ["k"], options: { start: "1", stop: "∞" } },
    },
  },

  // --- 4. 선형대수 (5) ---
  {
    op: "matrix",
    category: "선형대수",
    summary: "행렬식, 대각합, 랭크, 역행렬을 매개변수 조건 분기와 함께 보고합니다.",
    inputs: "행렬식 1개 (예: [a,0;0,1])",
    support: "real",
    caveat: "행은 세미콜론(;), 열은 쉼표(,)로 구분합니다.",
    example: { source: "[a,0;0,1]", op: "matrix" },
  },
  {
    op: "basis",
    category: "선형대수",
    summary: "행·열공간 기저, 영공간 기저, 랭크와 퇴화차수(nullity) 합 정리를 검증합니다.",
    inputs: "행렬 1개",
    support: "real",
    caveat: "기호 행렬보다는 숫자 또는 단순 매개변수 행렬에 적합합니다.",
    example: { source: "[1,2,3;2,4,6]", op: "basis" },
  },
  {
    op: "eigen",
    category: "선형대수",
    summary: "고유값, 고유벡터, 대각화 가능 여부 및 P, D 분해를 계산합니다.",
    inputs: "정사각행렬 1개 (실수 또는 복소수 모드)",
    support: "both",
    caveat: "실수 고유값이 없는 행렬은 복소수 범위로 전환해야 대각화됩니다.",
    example: {
      source: "[0,-1;1,0]",
      op: "eigen",
      settings: { system: "complex" },
    },
  },
  {
    op: "decompose",
    category: "선형대수",
    summary: "행렬의 LU 또는 QR 분해를 수행하고 선택적 우변 b에 대한 해와 잔차를 구합니다.",
    inputs: "행렬, 분해 방식(LU/QR), 선택적 우변 b",
    support: "real",
    caveat: "QR은 과결정 최소제곱 계에도 적용할 수 있습니다.",
    example: {
      source: "[1,0;1,1;1,2]",
      op: "decompose",
      settings: { options: { factorization: "QR", rhs: "[1;2;3]" } },
    },
  },
  {
    op: "svd",
    category: "선형대수",
    summary: "특이값 분해, 수치 랭크, 의사역행렬 및 선택적 우변 b의 최소노름해를 계산합니다.",
    inputs: "행렬, 상대 절단 기준, 선택적 우변 b",
    support: "real",
    caveat: "특이값 절단 기준에 따라 수치 랭크가 달라질 수 있습니다.",
    example: {
      source: "[1,1;1,1]",
      op: "svd",
      settings: { options: { cutoff: "10^(-12)", rhs: "[2;2]" } },
    },
  },

  // --- 5. 미분과 최적화 (8) ---
  {
    op: "gradient",
    category: "미분과 최적화",
    summary: "스칼라 함수의 그래디언트 벡터(n×1) 또는 행렬 변수에 대한 기울기 행렬을 구합니다.",
    inputs: "스칼라 목적식, 변수 순서, 선택적 기호 차원·대칭 가정",
    support: "real",
    caveat: "xᵀAx는 대칭 가정을 명시할 때만 2Ax로 축약합니다.",
    example: {
      source: "x^2+x*y+y^2",
      op: "gradient",
      settings: { vars: ["x", "y"] },
    },
  },
  {
    op: "differential",
    category: "미분과 최적화",
    summary: "스칼라·행렬 식의 기호 전미분 df를 차원과 곱의 순서를 보존해 계산합니다.",
    inputs: "수식, 미분할 변수(스칼라/행렬), 기호 가정",
    support: "real",
    caveat: "logdet(A), inv(A) 등은 양의 정부호·가역 가정과 함께 쓰세요.",
    example: {
      source: "logdet(A)",
      op: "differential",
      settings: {
        vars: ["A"],
        table: { A: mat("n", "n", "", { symmetric: true, pd: true }) },
      },
    },
  },
  {
    op: "jacobian",
    category: "미분과 최적화",
    summary: "벡터값 사상 g:ℝⁿ→ℝᵐ의 야코비안 행렬 Jᵢⱼ=∂gᵢ/∂xⱼ를 계산합니다.",
    inputs: "벡터 식 또는 기호 벡터 식, 입력 변수 순서",
    support: "real",
    caveat: "출력과 입력의 차원이 각각 행과 열 개수를 결정합니다.",
    example: {
      source: "[x*y;y^2]",
      op: "jacobian",
      settings: { vars: ["x", "y"] },
    },
  },
  {
    op: "hessian",
    category: "미분과 최적화",
    summary: "스칼라 함수의 2차 편도함수 행렬(헤시안)을 계산해 곡률·볼록성 분석에 씁니다.",
    inputs: "스칼라 식, 변수 순서",
    support: "real",
    caveat: "기호 행렬에 대한 고차 텐서 미분은 지원하지 않습니다.",
    example: {
      source: "x^2+x*y+y^2",
      op: "hessian",
      settings: { vars: ["x", "y"] },
    },
  },
  {
    op: "minimize",
    category: "미분과 최적화",
    summary: "제약 아래 목적식의 최솟값·최소점 집합 또는 미도달 하한·실행불가·무한 여부를 판정합니다.",
    inputs: "목적식, 결정변수, 제약, 기호/수치 방법",
    support: "real",
    caveat: "유리수 LP, 선형 등식 제약 이차식, 릿지를 정확 판정하며 일반 비선형은 미확인 범위를 표시합니다.",
    example: {
      source: "x^2+y^2",
      op: "minimize",
      settings: { vars: ["x", "y"], constraints: "x+y=1" },
    },
  },
  {
    op: "maximize",
    category: "미분과 최적화",
    summary: "제약 아래 목적식의 최댓값·최대점 집합 또는 미도달 상한을 판정합니다.",
    inputs: "목적식, 결정변수, 제약, 기호/수치 방법",
    support: "real",
    caveat: "최적해가 선분·면 전체이면 집합 형태로 반환합니다.",
    example: {
      source: "x+y",
      op: "maximize",
      settings: { vars: ["x", "y"], constraints: "x>=0, y>=0, x+y<=1" },
    },
  },
  {
    op: "kkt",
    category: "미분과 최적화",
    summary: "제약 최적화 문제의 정상성·쌍대 부호·상보여유(KKT) 1차 필요조건을 생성합니다.",
    inputs: "목적식, 결정변수, 제약 목록",
    support: "real",
    caveat: "전역성·충분조건은 별도로 확인해야 하며 미보장 안내를 함께 표시합니다.",
    example: {
      source: "x^2+y^2",
      op: "kkt",
      settings: { vars: ["x", "y"], constraints: "x+y>=1" },
    },
  },
  {
    op: "statics",
    category: "미분과 최적화",
    summary: "선택한 변수에 대한 편미분(비교정태)과 탄력성 (∂f/∂x)(x/f)을 동시에 계산합니다.",
    inputs: "수식 1개, 관심 매개변수 1개",
    support: "real",
    caveat: "분모 f 또는 x가 0이 되는 지점은 적용 조건에서 제외됩니다.",
    example: {
      source: "m/(2*p)",
      op: "statics",
      settings: { vars: ["p"] },
    },
  },

  // --- 6. 미분방정식과 동학 (5) ---
  {
    op: "ode",
    category: "미분방정식과 동학",
    summary: "상미분방정식의 일반해 또는 초기·경계 조건을 대입한 특수해를 구합니다.",
    inputs: "도함수가 포함된 등식, 독립변수, 미지 함수, 초기/경계 조건",
    support: "real",
    caveat: "독립변수와 미지 함수는 서로 다른 영문자 한 글자로 지정하세요.",
    example: {
      source: "y''+2y'+5y=0",
      op: "ode",
      settings: {
        options: { time: "t", states: "y", boundary: "y(0)=1, y'(0)=-1" },
      },
    },
  },
  {
    op: "ivp",
    category: "미분방정식과 동학",
    summary: "1계 연립 초기값 문제를 수치 적분하고, 선형 동차계이면 기호해와 오차를 비교합니다.",
    inputs: "상태별 1계 등식, 독립변수, 상태 순서, 초기 조건, 종료 시각",
    support: "real",
    caveat: "표본 오차 비교는 구간 전체의 엄밀한 오차 상계를 보장하지 않습니다.",
    example: {
      source: "y'=-y",
      op: "ivp",
      settings: {
        options: {
          reference: "선형 동차계",
          time: "t",
          states: "y",
          boundary: "y(0)=1",
          end: "1",
          tol: "10^(-9)",
          samples: "20",
        },
      },
    },
  },
  {
    op: "phase",
    category: "미분방정식과 동학",
    summary: "2변수 자율계의 방향장, 평형점과 여러 초기점의 궤적을 계산합니다.",
    inputs: "2개 상태 등식, 상태 순서, 평형점(선택), 초기점 행렬, 축 범위",
    support: "real",
    caveat: "순허수 고유값만으로는 점근 안정성을 단정하지 않습니다.",
    example: {
      source: "x'=y\ny'=-x",
      op: "phase",
      settings: {
        options: {
          states: "x,y",
          equilibrium: "[0;0]",
          paths: "[1,-1;1,0]",
          duration: "2π",
          bounds: "[-2,2;-2,2]",
        },
      },
    },
  },
  {
    op: "recurrence",
    category: "미분방정식과 동학",
    summary: "이산 시간 차분방정식의 궤적을 생성하고 고정점 주변 기울기(안정성)를 점검합니다.",
    inputs: "전이식, 현재 상태 순서, 초기 상태, 기간",
    support: "real",
    caveat: "고정점에서 미분 불가능하면 미분 불능 상태를 그대로 표시합니다.",
    example: {
      source: "x/2+1",
      op: "recurrence",
      settings: { options: { state: "x", initial: "0", periods: "5" } },
    },
  },
  {
    op: "bellman",
    category: "미분방정식과 동학",
    summary: "유한기간 역진 귀납 또는 할인 무한기간 가치 반복으로 최적 가치와 정책을 구합니다.",
    inputs: "보상 행렬, 전이확률, 할인율, 계획 기간/허용 잔차",
    support: "real",
    caveat: "전이확률 각 행의 합은 1이어야 하며 무한기간은 0≤β<1이 필요합니다.",
    example: {
      source: "[2]",
      op: "bellman",
      settings: {
        options: {
          mode: "유한기간",
          transition: "[1]",
          discount: "1/2",
          periods: "3",
        },
      },
    },
  },

  // --- 7. 확률과 자료 분석 (7) ---
  {
    op: "distribution",
    category: "확률과 자료 분석",
    summary: "이항·포아송·정규·지수·t·카이제곱·F 분포의 확률·밀도와 분위수를 계산합니다.",
    inputs: "값(또는 확률), 분포 종류, 계산 유형, 모수",
    support: "real",
    caveat: "분위수는 0<q<1 범위의 확률을 입력합니다.",
    example: {
      source: "2",
      op: "distribution",
      settings: {
        options: {
          family: "이항",
          measure: "확률·밀도",
          trials: "3",
          prob: "1/2",
        },
      },
    },
  },
  {
    op: "moments",
    category: "확률과 자료 분석",
    summary: "이산·연속·표·결합표 확률모형에서 기댓값, 분산, 공분산을 기호 또는 정확식으로 구합니다.",
    inputs: "변환식(예: x), 확률 모형 및 모수",
    support: "real",
    caveat: "기호 모수는 확률 공리(예: 0≤p≤1) 조건을 함께 표시합니다.",
    example: {
      source: "x",
      op: "moments",
      settings: { options: { law: "베르누이", p: "p" } },
    },
  },
  {
    op: "data",
    category: "확률과 자료 분석",
    summary: "CSV·탭 구분 표 자료를 미리 보고 산점도 및 후속 분석(/stats, /ols, /mle)용 열을 선택합니다.",
    inputs: "머리글 포함 CSV/TSV 텍스트, 선택적 표 이름",
    support: "real",
    caveat: "브라우저 로컬에서 처리하며 결측 행은 후속 수치 분석에서 자동 제외합니다.",
    example: {
      source: "x,y\n1,2\n2,4\n3,6",
      op: "data",
      settings: { options: { dataName: "선형표본" } },
    },
  },
  {
    op: "stats",
    category: "확률과 자료 분석",
    summary: "평균, 중앙값, 표본·모집단 분산, 표준편차 및 다열 자료의 상관계수를 계산합니다.",
    inputs: "벡터 또는 행렬(또는 /data에서 선택한 열)",
    support: "real",
    caveat: "표본분산(n−1)과 모집단 분산(n)을 함께 표시합니다.",
    example: { source: "[1,2,3]", op: "stats" },
  },
  {
    op: "test",
    category: "확률과 자료 분석",
    summary: "한 표본 t, Welch t, 대응표본 t, 정확 이항 검정과 신뢰구간·p값을 계산합니다.",
    inputs: "표본 자료(또는 성공 횟수), 검정 방법, 방향, 유의수준, 귀무값",
    support: "real",
    caveat: "정확 이항 검정은 정확한 유리수 p값을 반환합니다.",
    example: {
      source: "[1,2,3]",
      op: "test",
      settings: {
        options: {
          method: "한 표본 t",
          alt: "양측",
          alpha: "0.05",
          null: "2",
        },
      },
    },
  },
  {
    op: "ols",
    category: "확률과 자료 분석",
    summary: "최소제곱 회귀계수, 잔차, R², 잔차 제곱합 및 고전적/HC1 강건 표준오차를 계산합니다.",
    inputs: "관측 행렬 또는 /data 표, 반응·설명 열, 절편·공분산 옵션",
    support: "real",
    caveat: "설계행렬 열이 종속이면 유일한 계수를 얻지 못하고, 자유도 0이면 검정을 생략합니다.",
    example: {
      source: "[0,1;1,2;2,4]",
      op: "ols",
      settings: {
        options: { intercept: "포함", covariance: "고전적", alpha: "0.05" },
      },
    },
  },
  {
    op: "mle",
    category: "확률과 자료 분석",
    summary: "관측별 로그우도를 합산해 추정치, 점수벡터, 관측정보와 표준오차를 계산합니다.",
    inputs: "관측 표본, 행별 로그우도 식(변수 x), 모수 순서, 범위",
    support: "real",
    caveat: "기호 풀이가 어려운 모형은 수치 방법과 초기값·경계 상자를 사용하세요.",
    example: {
      source: "[1,0,1,1]",
      op: "mle",
      settings: {
        options: {
          loglik: "x*ln(p)+(1-x)*ln(1-p)",
          parameters: "p",
          method: "기호",
          lo: "0",
          hi: "1",
          edge: "포함",
        },
      },
    },
  },

  // --- 8. 변환과 공학 (5) ---
  {
    op: "laplace",
    category: "변환과 공학",
    summary: "단측 라플라스 순변환·수렴 반평면, 인과적 역변환, 원점 초기값 문제를 계산합니다.",
    inputs: "시간/변환 영역 식 또는 ODE, 연산 방향, 변수, 초기 조건",
    support: "real",
    caveat: "초기값 문제는 원점(t=0)에서의 조건을 기준으로 합니다.",
    example: {
      source: "\\exp(-2t)",
      op: "laplace",
      settings: { options: { direction: "순변환", time: "t", image: "s" } },
    },
  },
  {
    op: "fourier",
    category: "변환과 공학",
    summary: "주기신호의 실수 푸리에 급수 계수·부분합과 연속 각주파수 변환·역변환을 제공합니다.",
    inputs: "함수식, 연산(실수 급수/변환/역변환), 주기·차수 또는 변수",
    support: "real",
    caveat: "실수 급수의 구간은 주기 T를 중심으로 0 대칭(−T/2~T/2)입니다.",
    example: {
      source: "\\exp(-|t|)",
      op: "fourier",
      settings: {
        options: { analysis: "각주파수 변환", time: "t", image: "w" },
      },
    },
  },
  {
    op: "dft",
    category: "변환과 공학",
    summary: "균일 표본의 단측 이산 푸리에 스펙트럼(진폭·위상)과 역변환 오차를 계산합니다.",
    inputs: "신호 벡터 또는 시간-신호 행렬, 표본률(Hz)",
    support: "real",
    caveat: "균일 샘플링 간격을 전제합니다.",
    example: {
      source: "[1,sqrt(2)/2,0,-sqrt(2)/2,-1,-sqrt(2)/2,0,sqrt(2)/2]",
      op: "dft",
      settings: { options: { rate: "8" } },
    },
  },
  {
    op: "control",
    category: "변환과 공학",
    summary: "전달함수 G(s) 또는 상태공간(A,B,C,D)의 극점·안정성, 계단 응답, 보드 선도를 계산합니다.",
    inputs: "전달함수 G(s) 또는 상태행렬 A(B,C,D), 응답 시간, 각주파수 ω",
    support: "real",
    caveat: "단일 입출력(SISO) 선형 시불변계를 대상으로 합니다.",
    example: {
      source: "\\frac{1}{s+1}",
      op: "control",
      settings: {
        options: {
          representation: "전달함수 G(s)",
          duration: "5",
          omega: "1",
        },
      },
    },
  },
  {
    op: "heat",
    category: "변환과 공학",
    summary: "고정 경계 1차원 열전도 방정식을 유한차분으로 풀어 시간별 온도 분포를 계산합니다.",
    inputs: "초기 온도 분포 u(x,0), 막대 길이, 확산계수, 경계 온도, Δx, Δt",
    support: "real",
    caveat: "명시적 차분 안정성 조건(αΔt/Δx² ≤ 1/2)을 지키세요.",
    example: {
      source: "\\sin(\\pi x)",
      op: "heat",
      settings: {
        options: {
          length: "1",
          diffusivity: "1",
          left: "0",
          right: "0",
          duration: "0.1",
          dx: "0.02",
          dt: "0.0001",
        },
      },
    },
  },

  // --- 9. 사용자 함수와 시각화 (5) ---
  {
    op: "define",
    category: "사용자 함수와 시각화",
    summary: "후속 셀에서 재사용할 사용자 함수(예: f(x)=x²+1) 또는 미정의 기호 함수(예: f(x;θ))를 선언합니다.",
    inputs: "함수 정의식 또는 등호 없는 기호 함수 선언",
    support: "real",
    caveat: "정의가 바뀌면 의존하는 모든 후속 셀이 자동으로 무효화됩니다.",
    example: { source: "f(x)=x^2+1", op: "define" },
  },
  {
    op: "sweep",
    category: "사용자 함수와 시각화",
    summary: "매개변수 목록 또는 등간격 구간에서 식을 반복 평가해 행별 상태와 조건을 표로 정리합니다.",
    inputs: "수식, 반복 변수, 목록 또는 시작·끝·간격",
    support: "real",
    caveat: "미정의 행 양쪽은 그래프로 잇지 않으며 취소 시 완료된 행까지만 보존합니다.",
    example: {
      source: "x^2",
      op: "sweep",
      settings: {
        vars: ["x"],
        options: { sequence: "목록", list: "[-1,0,1]" },
      },
    },
  },
  {
    op: "plot",
    category: "사용자 함수와 시각화",
    summary: "불연속점 분리, 제외점 빈 원, 관측점 중첩, 매개변수 슬라이더를 지원하는 2D 그래프입니다.",
    inputs: "함수식, 가로축 변수, x/y 범위, 선택적 자료점·슬라이더",
    support: "real",
    caveat: "연결이 불분명한 급변 구간은 별도로 표시하며 교점 표본을 정확 근으로 복사하지 않습니다.",
    example: {
      source: "1/x",
      op: "plot",
      settings: { vars: ["x"], xmin: "-2", xmax: "2", data: "1 1" },
    },
  },
  {
    op: "contour",
    category: "사용자 함수와 시각화",
    summary: "이변수 함수의 등고선, 암시적 등식, 부등식 영역(열린 경계 점선)과 최적점을 겹쳐 그립니다.",
    inputs: "높이 함수 또는 등식, 두 축 변수, 축 범위, 선택적 제약·좌표",
    support: "real",
    caveat: "브라우저에서 SVG로 저장할 수 있습니다.",
    example: {
      source: "x^2+y^2",
      op: "contour",
      settings: {
        vars: ["x", "y"],
        constraints: "x+y=1",
        options: {
          bounds: "[-2,2;-2,2]",
          resolution: "24",
          levels: "[1/2,1,2]",
          extremum: "최소점",
        },
      },
    },
  },
  {
    op: "surface",
    category: "사용자 함수와 시각화",
    summary: "이변수 함수의 3차원 곡면을 회전·확대하고 고정 축 단면과 등고선을 함께 탐색합니다.",
    inputs: "높이 함수, 두 축 변수, 축 범위, 격자 해상도, 높이 목록",
    support: "real",
    caveat: "브라우저에서 시점 각도를 저장·복원하고 SVG로 내보낼 수 있습니다.",
    example: {
      source: "x^2+y^2",
      op: "surface",
      settings: {
        vars: ["x", "y"],
        options: { bounds: "[-2,2;-2,2]", resolution: "20", levels: "[1]" },
      },
    },
  },
];
