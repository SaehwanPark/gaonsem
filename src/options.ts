import { names, parse, Diagnostic, isCondition, type Expr } from "./parser";

type Field = {
  key: string;
  label: string;
  initial: string;
  choices?: readonly string[];
  endpoint?: boolean;
  raw?: boolean;
  matrix?: boolean;
  vector?: boolean;
  optional?: boolean;
  when?: [string, string];
};
const rhs: Field = {
  key: "rhs",
  label: "우변 b (선택)",
  initial: "",
  optional: true,
  matrix: true,
};
const optimize: Field[] = [
  {
    key: "algorithm",
    label: "최적화 방법",
    initial: "기호",
    choices: ["기호", "수치"],
  },
  {
    key: "starts",
    label: "시작점 · 열마다 한 점",
    initial: "[1;1]",
    vector: true,
    when: ["algorithm", "수치"],
  },
  {
    key: "precision",
    label: "허용 오차",
    initial: "10^(-9)",
    when: ["algorithm", "수치"],
  },
  {
    key: "maxsteps",
    label: "최대 반복",
    initial: "300",
    when: ["algorithm", "수치"],
  },
];
const fields: Record<string, Field[]> = {
  reduce: [
    {
      key: "quantifier",
      label: "한정사",
      initial: "∃",
      choices: ["∃", "∀"],
    },
  ],
  transform: [
    {
      key: "method",
      label: "변환 방식",
      initial: "정리(collect)",
      choices: [
        "정리(collect)",
        "계수 추출(coeff)",
        "통분(together)",
        "약분(cancel)",
        "부분분수(apart)",
        "분자(numer)",
        "분모(denom)",
        "대수 전개(expand)",
        "인수분해(factor)",
        "삼각 정리(trigsimp)",
        "삼각 전개(expand_trig)",
        "로그 결합(logcombine)",
        "로그 전개(expand_log)",
        "지수→삼각",
        "삼각→지수",
        "가정 정리(refine)",
        "부분식 치환(replace)",
      ],
    },
    {
      key: "target",
      label: "대상 변수·부분식 (선택)",
      initial: "",
      optional: true,
    },
    {
      key: "power",
      label: "계수 차수",
      initial: "1",
      when: ["method", "계수 추출(coeff)"],
    },
    {
      key: "replacement",
      label: "치환할 새 식",
      initial: "",
      optional: true,
      when: ["method", "부분식 치환(replace)"],
    },
    {
      key: "path",
      label: "부분식 경로 (예: 0.1, 비우면 전체)",
      initial: "",
      raw: true,
      optional: true,
    },
  ],
  surface: [
    {
      key: "bounds",
      label: "축 범위 [왼쪽,오른쪽;아래,위]",
      initial: "[-2,2;-2,2]",
      matrix: true,
    },
    { key: "resolution", label: "축별 구간 수", initial: "40" },
    {
      key: "levels",
      label: "높이 목록",
      initial: "[1]",
      vector: true,
      optional: true,
    },
  ],
  contour: [
    {
      key: "bounds",
      label: "축 범위 [왼쪽,오른쪽;아래,위]",
      initial: "[-2,2;-2,2]",
      matrix: true,
    },
    { key: "resolution", label: "축별 구간 수", initial: "48" },
    {
      key: "levels",
      label: "높이 목록",
      initial: "[1]",
      vector: true,
      optional: true,
    },
    {
      key: "extremum",
      label: "최적점 겹치기",
      initial: "없음",
      choices: ["없음", "최소점", "최대점"],
    },
    {
      key: "marker",
      label: "추가 좌표 (선택)",
      initial: "",
      matrix: true,
      optional: true,
    },
  ],
  sweep: [
    {
      key: "sequence",
      label: "반복 방식",
      initial: "목록",
      choices: ["목록", "구간"],
    },
    {
      key: "list",
      label: "매개변수 목록",
      initial: "[-1,0,1]",
      matrix: true,
      when: ["sequence", "목록"],
    },
    {
      key: "start",
      label: "반복 시작",
      initial: "0",
      when: ["sequence", "구간"],
    },
    {
      key: "stop",
      label: "반복 끝",
      initial: "0.3",
      when: ["sequence", "구간"],
    },
    {
      key: "step",
      label: "반복 간격",
      initial: "0.1",
      when: ["sequence", "구간"],
    },
  ],
  heat: [
    { key: "length", label: "막대 길이", initial: "1" },
    { key: "diffusivity", label: "확산계수", initial: "1" },
    { key: "left", label: "왼쪽 온도", initial: "0" },
    { key: "right", label: "오른쪽 온도", initial: "0" },
    { key: "duration", label: "종료 시간", initial: "0.1" },
    { key: "dx", label: "공간 간격 Δx", initial: "0.02" },
    { key: "dt", label: "시간 간격 Δt", initial: "0.0001" },
  ],
  control: [
    {
      key: "representation",
      label: "선형계 표현",
      initial: "전달함수 G(s)",
      choices: ["전달함수 G(s)", "상태행렬 A"],
    },
    {
      key: "B",
      label: "입력 B",
      initial: "[1]",
      matrix: true,
      when: ["representation", "상태행렬 A"],
    },
    {
      key: "C",
      label: "출력 C",
      initial: "[1]",
      matrix: true,
      when: ["representation", "상태행렬 A"],
    },
    {
      key: "D",
      label: "직접 전달 D",
      initial: "0",
      when: ["representation", "상태행렬 A"],
    },
    { key: "duration", label: "응답 시간 (초)", initial: "5" },
    { key: "omega", label: "확인할 각주파수 (rad/s)", initial: "1" },
  ],
  dft: [
    { key: "rate", label: "표본률 (Hz)", initial: "8" },
    {
      key: "signal",
      label: "신호 열 번호 (기본 마지막)",
      initial: "",
      optional: true,
    },
    {
      key: "clock",
      label: "시간 열 번호 (두 열이면 기본 1)",
      initial: "",
      optional: true,
    },
  ],
  fourier: [
    {
      key: "analysis",
      label: "푸리에 연산",
      initial: "실수 급수",
      choices: ["실수 급수", "각주파수 변환", "각주파수 역변환"],
    },
    { key: "time", label: "시간 변수", initial: "t", raw: true },
    {
      key: "image",
      label: "각주파수 변수",
      initial: "w",
      raw: true,
      when: ["analysis", "각주파수 변환"],
    },
    {
      key: "image",
      label: "각주파수 변수",
      initial: "w",
      raw: true,
      when: ["analysis", "각주파수 역변환"],
    },
    {
      key: "period",
      label: "주기 T (중심 0)",
      initial: "2π",
      when: ["analysis", "실수 급수"],
    },
    {
      key: "harmonics",
      label: "부분합 차수",
      initial: "5",
      when: ["analysis", "실수 급수"],
    },
  ],
  laplace: [
    {
      key: "direction",
      label: "라플라스 연산",
      initial: "순변환",
      choices: ["순변환", "역변환", "초기값 문제"],
    },
    { key: "time", label: "시간 변수", initial: "t", raw: true },
    { key: "image", label: "변환 변수", initial: "s", raw: true },
    {
      key: "states",
      label: "미지 함수",
      initial: "y",
      raw: true,
      when: ["direction", "초기값 문제"],
    },
    {
      key: "boundary",
      label: "원점 초기 조건",
      initial: "y(0)=3",
      raw: true,
      when: ["direction", "초기값 문제"],
    },
  ],
  mle: [
    {
      key: "loglik",
      label: "행별 로그우도 · 관측값 x",
      initial: "x*ln(p)+(1-x)*ln(1-p)",
    },
    { key: "parameters", label: "모수 순서", initial: "p", raw: true },
    {
      key: "method",
      label: "추정 방법",
      initial: "기호",
      choices: ["기호", "수치"],
    },
    {
      key: "lo",
      label: "모수 하한",
      initial: "0",
      endpoint: true,
      when: ["method", "기호"],
    },
    {
      key: "hi",
      label: "모수 상한",
      initial: "1",
      endpoint: true,
      when: ["method", "기호"],
    },
    {
      key: "box",
      label: "모수별 [하한, 상한]",
      initial: "[0,1]",
      matrix: true,
      when: ["method", "수치"],
    },
    {
      key: "edge",
      label: "모수 경계",
      initial: "포함",
      choices: ["포함", "제외"],
    },
    {
      key: "initial",
      label: "추정 초기값",
      initial: "1/2",
      vector: true,
      when: ["method", "수치"],
    },
  ],
  ols: [
    {
      key: "response",
      label: "반응 열 이름·번호 (기본 마지막)",
      initial: "",
      raw: true,
      optional: true,
    },
    {
      key: "predictors",
      label: "설명 열 순서 (기본 나머지)",
      initial: "",
      raw: true,
      optional: true,
    },
    {
      key: "intercept",
      label: "절편",
      initial: "포함",
      choices: ["포함", "제외"],
    },
    {
      key: "covariance",
      label: "공분산 추정",
      initial: "고전적",
      choices: ["고전적", "HC1"],
    },
    { key: "alpha", label: "유의수준", initial: "0.05" },
  ],
  test: [
    {
      key: "method",
      label: "검정 방법",
      initial: "한 표본 t",
      choices: ["한 표본 t", "Welch t", "대응표본 t", "정확 이항"],
    },
    {
      key: "alt",
      label: "대립가설 방향",
      initial: "양측",
      choices: ["양측", "좌측", "우측"],
    },
    { key: "alpha", label: "유의수준", initial: "0.05" },
    {
      key: "null",
      label: "귀무 평균",
      initial: "0",
      when: ["method", "한 표본 t"],
    },
    {
      key: "null",
      label: "귀무 평균 차",
      initial: "0",
      when: ["method", "Welch t"],
    },
    {
      key: "null",
      label: "귀무 평균 차",
      initial: "0",
      when: ["method", "대응표본 t"],
    },
    {
      key: "other",
      label: "둘째 표본 (두 열이면 생략)",
      initial: "",
      matrix: true,
      optional: true,
      when: ["method", "Welch t"],
    },
    {
      key: "other",
      label: "둘째 표본 (두 열이면 생략)",
      initial: "",
      matrix: true,
      optional: true,
      when: ["method", "대응표본 t"],
    },
    {
      key: "p0",
      label: "귀무 비율",
      initial: "1/2",
      when: ["method", "정확 이항"],
    },
    {
      key: "trials",
      label: "시행 수 (성공 횟수 입력 시)",
      initial: "3",
      when: ["method", "정확 이항"],
    },
  ],
  moments: [
    {
      key: "law",
      label: "확률 모형",
      initial: "베르누이",
      choices: [
        "베르누이",
        "이항",
        "포아송",
        "정규",
        "지수",
        "확률표",
        "결합표",
        "밀도",
      ],
    },
    { key: "p", label: "성공 확률", initial: "p", when: ["law", "베르누이"] },
    { key: "p", label: "성공 확률", initial: "1/2", when: ["law", "이항"] },
    { key: "n", label: "시행 횟수", initial: "3", when: ["law", "이항"] },
    { key: "mu", label: "평균", initial: "2", when: ["law", "포아송"] },
    { key: "mu", label: "평균", initial: "0", when: ["law", "정규"] },
    { key: "sd", label: "표준편차", initial: "1", when: ["law", "정규"] },
    { key: "rate", label: "율 모수", initial: "1", when: ["law", "지수"] },
    {
      key: "distribution",
      label: "표 · 행마다 x, 확률",
      initial: "[0,1/2;1,1/2]",
      matrix: true,
      when: ["law", "확률표"],
    },
    {
      key: "joint",
      label: "결합표 · 행마다 x, y, 확률",
      initial: "[0,0,1/2;1,1,1/2]",
      matrix: true,
      when: ["law", "결합표"],
    },
    {
      key: "density",
      label: "확률밀도 f(x)",
      initial: "2x",
      when: ["law", "밀도"],
    },
    {
      key: "lo",
      label: "구간 하한",
      initial: "0",
      endpoint: true,
      when: ["law", "밀도"],
    },
    {
      key: "hi",
      label: "구간 상한",
      initial: "1",
      endpoint: true,
      when: ["law", "밀도"],
    },
  ],
  distribution: [
    {
      key: "family",
      label: "확률분포",
      initial: "정규",
      choices: ["이항", "포아송", "정규", "지수", "t", "카이제곱", "F"],
    },
    {
      key: "measure",
      label: "확률 계산",
      initial: "확률·밀도",
      choices: ["확률·밀도", "분위수"],
    },
    {
      key: "trials",
      label: "시행 횟수",
      initial: "3",
      when: ["family", "이항"],
    },
    {
      key: "prob",
      label: "성공 확률",
      initial: "1/2",
      when: ["family", "이항"],
    },
    { key: "mean", label: "평균", initial: "2", when: ["family", "포아송"] },
    { key: "mu", label: "평균", initial: "0", when: ["family", "정규"] },
    { key: "sd", label: "표준편차", initial: "1", when: ["family", "정규"] },
    { key: "rate", label: "율 모수", initial: "1", when: ["family", "지수"] },
    { key: "df", label: "자유도", initial: "10", when: ["family", "t"] },
    { key: "df", label: "자유도", initial: "4", when: ["family", "카이제곱"] },
    { key: "df", label: "분자 자유도", initial: "5", when: ["family", "F"] },
    { key: "df2", label: "분모 자유도", initial: "10", when: ["family", "F"] },
  ],
  bellman: [
    {
      key: "mode",
      label: "계획 기간",
      initial: "유한기간",
      choices: ["유한기간", "할인 무한기간"],
    },
    {
      key: "transition",
      label: "전이확률 · 상태별 행동 행 × 다음 상태 열",
      initial: "[1]",
      matrix: true,
    },
    { key: "discount", label: "할인율", initial: "1/2" },
    {
      key: "periods",
      label: "기간 (종료 가치 0)",
      initial: "3",
      when: ["mode", "유한기간"],
    },
    {
      key: "tol",
      label: "목표 잔차",
      initial: "10^(-12)",
      when: ["mode", "할인 무한기간"],
    },
    {
      key: "iterations",
      label: "최대 반복",
      initial: "500",
      when: ["mode", "할인 무한기간"],
    },
  ],
  recurrence: [
    { key: "state", label: "현재 상태 순서", initial: "x", raw: true },
    { key: "initial", label: "초기 상태", initial: "0", vector: true },
    { key: "periods", label: "기간", initial: "20" },
  ],
  phase: [
    { key: "states", label: "상태 순서", initial: "x,y", raw: true },
    {
      key: "equilibrium",
      label: "평형점 (비우면 탐색)",
      initial: "[0;0]",
      matrix: true,
      optional: true,
    },
    {
      key: "paths",
      label: "초기점 · 열마다 한 점",
      initial: "[1,-1;1,0]",
      matrix: true,
    },
    { key: "duration", label: "진행 시간", initial: "2π" },
    {
      key: "bounds",
      label: "축 범위 [왼쪽,오른쪽;아래,위]",
      initial: "[-2,2;-2,2]",
      matrix: true,
    },
  ],
  ivp: [
    {
      key: "reference",
      label: "기호해 비교",
      initial: "사용 안 함",
      choices: ["사용 안 함", "선형 동차계"],
    },
    { key: "time", label: "독립변수", initial: "t", raw: true },
    { key: "states", label: "상태 순서", initial: "y", raw: true },
    { key: "boundary", label: "초기 조건", initial: "y(0)=1", raw: true },
    { key: "end", label: "종료 시각", initial: "1" },
    { key: "tol", label: "허용 오차", initial: "10^(-9)" },
    { key: "samples", label: "출력 구간 수", initial: "100" },
  ],
  data: [
    {
      key: "dataName",
      label: "표 이름 (선택)",
      initial: "",
      raw: true,
      optional: true,
    },
  ],
  ode: [
    { key: "time", label: "독립변수", initial: "t", raw: true },
    { key: "states", label: "미지 함수", initial: "y", raw: true },
    { key: "boundary", label: "초기·경계 조건", initial: "", raw: true },
  ],
  minimize: optimize,
  maximize: optimize,
  root: [
    {
      key: "search",
      label: "근 탐색",
      initial: "구간",
      choices: ["구간", "초깃값"],
    },
    { key: "left", label: "왼쪽 끝", initial: "0", when: ["search", "구간"] },
    {
      key: "right",
      label: "오른쪽 끝",
      initial: "1",
      when: ["search", "구간"],
    },
    {
      key: "seed",
      label: "초깃값 또는 열벡터",
      initial: "1",
      vector: true,
      when: ["search", "초깃값"],
    },
    { key: "accuracy", label: "목표 자릿수", initial: "14" },
    { key: "iterations", label: "반복 한도", initial: "100" },
  ],
  svd: [{ key: "cutoff", label: "상대 절단 기준", initial: "10^(-12)" }, rhs],
  decompose: [
    {
      key: "factorization",
      label: "분해",
      initial: "LU",
      choices: ["LU", "QR"],
    },
    rhs,
  ],
  multiple: [
    {
      key: "dimension",
      label: "적분 순서 · 안쪽부터",
      initial: "이중",
      choices: ["이중", "삼중"],
    },
    ...["y", "x", "z"].flatMap((name, i): Field[] => {
      const when: [string, string] | undefined =
        i === 2 ? ["dimension", "삼중"] : undefined;
      return [
        { key: "axis" + i, label: i + 1 + "차 변수", initial: name, when },
        { key: "lo" + i, label: i + 1 + "차 하한", initial: "0", when },
        { key: "hi" + i, label: i + 1 + "차 상한", initial: "1", when },
      ];
    }),
  ],
  definite: [
    { key: "lower", label: "하한", initial: "0", endpoint: true },
    { key: "upper", label: "상한", initial: "1", endpoint: true },
    {
      key: "method",
      label: "적분 방법",
      initial: "일반",
      choices: ["일반", "코시 주값", "수치"],
    },
    {
      key: "tolerance",
      label: "목표 절대오차",
      initial: "10^(-12)",
      when: ["method", "수치"],
    },
    {
      key: "budget",
      label: "최대 평가 횟수",
      initial: "10000",
      when: ["method", "수치"],
    },
  ],
  complex: [
    {
      key: "form",
      label: "표현",
      initial: "직교형",
      choices: ["직교형", "극형식"],
    },
  ],
  sum: [
    { key: "start", label: "시작 정수", initial: "1" },
    { key: "stop", label: "끝 정수 또는 ∞", initial: "∞", endpoint: true },
  ],
  taylor: [
    { key: "center", label: "전개점", initial: "0" },
    { key: "degree", label: "최고차수", initial: "3" },
    {
      key: "comparison",
      label: "원함수 비교",
      initial: "사용 안 함",
      choices: ["사용 안 함", "구간 지정"],
    },
    {
      key: "left",
      label: "비교 시작",
      initial: "0",
      when: ["comparison", "구간 지정"],
    },
    {
      key: "right",
      label: "비교 끝",
      initial: "1",
      when: ["comparison", "구간 지정"],
    },
  ],
  limit: [
    { key: "point", label: "접근점", initial: "0", endpoint: true },
    {
      key: "side",
      label: "방향",
      initial: "양쪽",
      choices: ["양쪽", "왼쪽", "오른쪽"],
    },
  ],
};
export const parameters = (op: string, options: Record<string, string>) =>
  (fields[op] ?? []).filter(
    (f) =>
      !f.when ||
      (options[f.when[0]] ??
        fields[op].find((x) => x.key === f.when?.[0])?.initial) === f.when[1],
  );
export const optionSummary = (op: string, options: Record<string, string>) =>
  parameters(op, options)
    .filter((f) => !f.optional || (options[f.key] ?? f.initial).trim())
    .map((f) => f.label + " " + (options[f.key] ?? f.initial))
    .join(" · ");
export function optionValues(
  op: string,
  options: Record<string, string>,
  scope?: { known: Set<string>; resolve: (e: Expr) => Expr },
) {
  const values: Record<string, Expr | string> = {};
  for (const f of parameters(op, options)) {
    const raw = (options[f.key] ?? f.initial).trim();
    if (f.optional && !raw) continue;
    if (f.raw) {
      values[f.key] = raw;
      continue;
    }
    if (f.choices) {
      if (!f.choices.includes(raw))
        throw new Diagnostic(
          f.label + " 항목을 선택하세요.",
          0,
          raw.length,
          f.key,
        );
      values[f.key] = raw;
    } else if (f.endpoint && /^[+-]?(?:∞|inf|\\infty)$/.test(raw)) {
      values[f.key] = raw.startsWith("-") ? "-inf" : "inf";
    } else {
      const parsed = parse(raw, f.key, undefined, scope?.known);
      let e = parsed;
      if (scope) {
        try {
          e = scope.resolve(parsed);
        } catch (error) {
          if (error instanceof Diagnostic)
            throw new Diagnostic(error.message, error.start, error.end, f.key);
          throw error;
        }
      }
      if (f.matrix && e.op !== "matrix")
        throw new Diagnostic(
          f.label + "에 행렬을 입력하세요.",
          0,
          raw.length,
          f.key,
        );
      if (isCondition(e) || (!f.matrix && !f.vector && e.op === "matrix"))
        throw new Diagnostic(
          f.label + "에 스칼라 식을 넣으세요.",
          0,
          raw.length,
          f.key,
        );
      values[f.key] = e;
    }
  }
  if (op === "multiple") {
    const done = new Set<string>();
    for (let i = 0; i < (values.dimension === "이중" ? 2 : 3); i++) {
      const axis = values["axis" + i];
      if (typeof axis === "string" || axis.op !== "sym" || done.has(axis.value))
        throw new Diagnostic(
          "적분 변수를 중복 없이 한 개씩 입력하세요.",
          0,
          1,
          "axis" + i,
        );
      done.add(axis.value);
      for (const key of ["lo" + i, "hi" + i]) {
        const bound = values[key];
        if (
          typeof bound !== "string" &&
          names([bound]).some((k) => done.has(k))
        )
          throw new Diagnostic(
            "경계에는 현재 변수나 이미 적분한 변수를 쓸 수 없습니다.",
            0,
            bound.end,
            key,
          );
      }
    }
  }
  return values;
}

export function dynamics(op: string, options: Record<string, string>) {
  if (op === "laplace" && options.direction === "초기값 문제") op = "ode";
  if (op !== "ode" && op !== "ivp" && op !== "phase") return undefined;
  const time = (options.time ?? "t").trim();
  const states = (options.states ?? (op === "phase" ? "x,y" : "y"))
    .split(",")
    .map((v) => v.trim());
  if (
    !/^[a-zA-Z]$/.test(time) ||
    (op === "ode"
      ? states.length !== 1
      : op === "phase"
        ? states.length !== 2
        : states.length > 6) ||
    new Set(states).size !== states.length ||
    states.some((v) => v === time || !/^[a-zA-Z]$/.test(v))
  )
    throw new Diagnostic(
      "독립변수와 미지 함수는 서로 다른 영문자 한 글자로 입력하세요.",
      0,
      1,
      "states",
    );
  return { time, states };
}
