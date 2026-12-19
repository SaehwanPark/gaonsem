import { parse, Diagnostic, isCondition, type Expr } from "./parser";

type Field = {
  key: string;
  label: string;
  initial: string;
  choices?: readonly string[];
  endpoint?: boolean;
  when?: [string, string];
};
const fields: Record<string, Field[]> = {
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
  (fields[op] ?? []).filter((f) => !f.when || options[f.when[0]] === f.when[1]);
export const optionSummary = (op: string, options: Record<string, string>) =>
  parameters(op, options)
    .map((f) => f.label + " " + (options[f.key] ?? f.initial))
    .join(" · ");
export function optionValues(op: string, options: Record<string, string>) {
  const values: Record<string, Expr | string> = {};
  for (const f of parameters(op, options)) {
    const raw = (options[f.key] ?? f.initial).trim();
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
      const e = parse(raw, f.key);
      if (isCondition(e) || e.op === "matrix")
        throw new Diagnostic(
          f.label + "에 스칼라 식을 넣으세요.",
          0,
          raw.length,
          f.key,
        );
      values[f.key] = e;
    }
  }
  return values;
}
