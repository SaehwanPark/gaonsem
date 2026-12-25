import { useState } from "react";
import { type Expr, tex } from "./parser";
import { MathText } from "./shared";

type Item = { path: string; node: Expr; depth: number; label: string };

const opLabels: Record<string, string> = {
  "+": "합",
  "-": "차",
  "*": "곱",
  "/": "분수",
  "^": "거듭제곱",
  neg: "부호 반전",
  abs: "절댓값",
  sqrt: "제곱근",
  ln: "로그",
  exp: "지수",
  sum: "합 기호",
  prod: "곱 기호",
  int: "적분",
  hold: "보류",
  invoke: "함수 호출",
  piecewise: "조건부 식",
};

function flatten(e: Expr, path = "", depth = 0, out: Item[] = []): Item[] {
  if (out.length >= 64) return out;
  if (e.op !== "sym" && e.op !== "num" && e.op !== "const") {
    out.push({
      path: path || "root",
      node: e,
      depth,
      label: opLabels[e.op] ?? e.op,
    });
  }
  e.args.forEach((child, idx) => {
    const next = path ? `${path}.${idx}` : String(idx);
    flatten(child, next, depth + 1, out);
  });
  return out;
}

export function SubexprPicker({
  expr,
  selected,
  onSelect,
}: {
  expr: Expr;
  selected: string;
  onSelect: (path: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const items = flatten(expr);
  if (items.length <= 1) return null;
  return (
    <details
      className="symbols"
      open={open || !!selected}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        부분식 선택{selected ? ` · 경로 ${selected}` : ""}
      </summary>
      <small>
        수식 트리에서 변환 또는 치환을 적용할 부분식을 고르세요.
      </small>
      <div className="line" style={{ flexWrap: "wrap", gap: "0.35rem" }}>
        {items.map((item) => (
          <button
            type="button"
            key={item.path}
            aria-pressed={selected === item.path}
            onClick={() =>
              onSelect(item.path === selected ? "" : item.path)
            }
          >
            <small>{item.label}</small>{" "}
            <MathText text={tex(item.node)} />
          </button>
        ))}
      </div>
    </details>
  );
}
