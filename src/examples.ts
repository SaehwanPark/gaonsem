import { cell, type Settings } from "./model";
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
];
export function sample(e: Example) {
  return cell(e.source, e.options);
}
