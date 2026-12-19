import { matrix, vector } from "./shapes";
import { cell, loadDocument, type Settings } from "./model";
export type Example = {
  title: string;
  source: string;
  options: Partial<Settings>;
  description: string;
};
export const examples: Example[] = [
  {
    title: "약분과 제외점",
    source: "\\frac{x^2-4}{x-2}",
    options: { op: "simplify" },
    description: "결과에서 그래프를 열어 (2, 4)의 빈 원을 확인하세요.",
  },
  {
    title: "계수에 따른 두 근",
    source: "a x^2=b",
    options: { op: "solve", vars: ["x"] },
    description: "a와 b에 따른 다섯 경우를 비교하세요.",
  },
  {
    title: "가짜 해 제외",
    source: "\\frac{x^2-1}{x-1}=2",
    options: { op: "solve" },
    description: "분모가 0인 해는 제외됩니다.",
  },
  {
    title: "두 직선의 교점",
    source: "x+y=2\nx+a y=b",
    options: { op: "solve", vars: ["x", "y"] },
    description: "자유변수가 생기는 조건을 살펴보세요.",
  },
  {
    title: "근호와 미분",
    source: "\\sqrt{x^2}",
    options: { op: "simplify" },
    description: "미분한 뒤 첫 셀에 x>0을 가정해 보세요.",
  },
  {
    title: "작은 차이와 정밀도",
    source: "\\sqrt{2}-\\frac{99}{70}",
    options: { op: "numeric" },
    description: "10자리 근삿값과 정확식을 함께 봅니다.",
  },
  {
    title: "관측점과 기울기",
    source: "a x+1",
    options: {
      op: "plot",
      vars: ["x"],
      xmin: "0",
      xmax: "4",
      sliders: { a: { min: "0", max: "3", step: "1/2", current: "1" } },
      data: "0 1\n1 3\n2 5\n3 7",
    },
    description: "a를 2로 바꾸어 관측점과 맞춰 보세요.",
  },
  {
    title: "미해결 범위",
    source: "\\sin(x)=x/2",
    options: { op: "solve" },
    description: "확인한 해와 남은 실수 범위를 구분합니다.",
  },
  {
    title: "분수 입력 고치기",
    source: "\\frac{1}{",
    options: {},
    description: "분모와 닫는 중괄호를 입력하세요.",
  },
  {
    title: "일차방정식의 세 경우",
    source: "ax=b",
    options: { op: "solve", vars: ["x"] },
    description: "첫 답에 a=3, b=1을 대입해 보세요.",
  },
  {
    title: "비대칭 이차형식",
    source: "x^T A x",
    options: {
      op: "gradient",
      vars: ["x"],
      table: { x: vector("n", "[1;2]"), A: matrix("n", "n", "[1,2;0,3]") },
    },
    description: "그래디언트와 대입값 (6, 14)를 비교하세요.",
  },
  {
    title: "선형 사상의 야코비안",
    source: "Ax+b",
    options: {
      op: "jacobian",
      vars: ["x"],
      table: { A: matrix("m", "n"), x: vector("n"), b: vector("m") },
    },
    description: "출력과 입력의 차원이 각각 행과 열이 됩니다.",
  },
  {
    title: "행렬의 제곱 노름",
    source: "\\|X\\|_F^2",
    options: { op: "gradient", vars: ["X"], table: { X: matrix("m", "n") } },
    description: "프로베니우스 노름 제곱의 행렬 미분입니다.",
  },
  {
    title: "릿지 목적식의 기울기",
    source: "\\|Xw-y\\|_2^2+\\lambda\\|w\\|_2^2",
    options: {
      op: "gradient",
      vars: ["w"],
      table: { X: matrix("m", "n"), w: vector("n"), y: vector("m") },
    },
    description: "그래디언트와 헤시안을 비교해 보세요.",
  },
  {
    title: "열린 경계의 최솟값",
    source: "(x-2)^2",
    options: { op: "minimize", vars: ["x"], constraints: "0<x<1" },
    description: "오른쪽 제약을 ≤로 바꿔 도달 여부를 확인하세요.",
  },
  {
    title: "등식 제약 이차식",
    source: "x^2+y^2",
    options: { op: "minimize", vars: ["x", "y"], constraints: "x+y=1" },
    description: "제약을 만족하는 방향에서 전역 최소점을 찾습니다.",
  },
  {
    title: "최댓값을 갖는 선분",
    source: "x+y",
    options: {
      op: "maximize",
      vars: ["x", "y"],
      constraints: "x>=0, y>=0, x+y<=1",
    },
    description: "최댓값에 도달하는 모든 점을 찾습니다.",
  },
  {
    title: "같은 열이 두 개인 릿지",
    source: "\\|Xw-y\\|_2^2+\\lambda\\|w\\|_2^2",
    options: {
      op: "minimize",
      vars: ["w"],
      assume: "\\lambda>=0",
      table: {
        X: matrix("2", "2", "[1,1;2,2]"),
        y: vector("2", "[2;4]"),
        w: vector("2"),
      },
    },
    description: "첫 번째 해에 λ=10을 대입해 잔차와 벌점을 비교하세요.",
  },
  {
    title: "릿지 회귀 검산",
    source: "\\|Xw-y\\|_2^2+\\lambda\\|w\\|_2^2",
    options: {
      op: "minimize",
      vars: ["w"],
      table: {
        X: matrix("2", "2", "[1,0;0,1]"),
        y: vector("2", "[2;4]"),
        w: vector("2"),
        lambda: {
          kind: "scalar",
          rows: "1",
          cols: "1",
          value: "1",
          symmetric: false,
        },
      },
    },
    description: "단위행렬로 계수와 목적값을 직접 확인합니다.",
  },
];
export function sample(e: Example) {
  return cell(e.source, e.options);
}

// Loading a packaged lesson follows the same validation path as a user file.
// The worker is started only by the user's calculation command.
const files = import.meta.glob<string>("./lessons/*.gaonsem.json", {
  eager: true,
  query: "?raw",
  import: "default",
});
export const lessons = [
  {
    key: "demand",
    title: "경제학 · 예산과 수요",
    description: "소득과 가격을 바꿔 예산선과 자기 가격탄력성을 확인합니다.",
  },
  {
    key: "ols",
    title: "계량경제학 · 회귀 잔차",
    description: "표의 관측값을 수정해 산점도와 회귀계수, 잔차를 비교합니다.",
  },
  {
    key: "log",
    title: "수학 · 테일러 다항식",
    description: "전개 차수를 높여 로그함수의 근사와 원식의 정적분을 살핍니다.",
  },
  {
    key: "oscillator",
    title: "공학 · 감쇠진동",
    description: "초기 변위를 바꿔 기호해와 수치해의 차이를 읽습니다.",
  },
] as const;
export function openLesson(key: (typeof lessons)[number]["key"]) {
  return loadDocument(files["./lessons/" + key + ".gaonsem.json"]);
}
