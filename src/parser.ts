export type Expr = {
  op: string;
  args: Expr[];
  value: string;
  start: number;
  end: number;
};
export class Diagnostic extends Error {
  constructor(
    message: string,
    readonly start = 0,
    readonly end = start + 1,
    readonly field = "source",
  ) {
    super(message);
  }
}
const greek =
  "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega".split(
    " ",
  );
const aliases = new Map(
  Object.entries({
    "\\cdot": "*",
    "\\times": "*",
    "·": "*",
    "×": "*",
    "−": "-",
    "÷": "/",
    "\\div": "/",
    "\\le": "<=",
    "\\leq": "<=",
    "≤": "<=",
    "\\ge": ">=",
    "\\geq": ">=",
    "≥": ">=",
    "≠": "!=",
    "\\ne": "!=",
    "\\neq": "!=",
    "\\dfrac": "frac",
    "\\tfrac": "frac",
    "\\frac": "frac",
    "\\sqrt": "sqrt",
    "√": "sqrt",
    "\\lvert": "|",
    "\\rvert": "|",
    "\\vert": "|",
    "\\lVert": "‖",
    "\\rVert": "‖",
    "\\|": "‖",
    "||": "‖",
    "\\odot": "⊙",
    "\\in": "in",
    "∈": "in",
    "\\mathbb{Z}": "ℤ",
    Z: "Z",
    "\\exponentialE": "ℯ",
    "\\mathrm{e}": "ℯ",
    "\\varpi": "pi",
    ϖ: "pi",
  }),
);
for (const [i, c] of [..."αβγδεζηθικλμνξοπρστυφχψω"].entries()) {
  const name = greek[i];
  aliases.set(c, name);
  aliases.set("\\" + name, name);
  if (name.length > 1) aliases.set(name, name);
}
aliases.set("π", "π");
aliases.set("\\pi", "π");
aliases.set("\\mathrm{i}", "ⅈ");
aliases.set("\\imaginaryI", "ⅈ");
const constant = (t: string) => t === "π" || t === "ℯ" || t === "ⅈ";
export const trig = [
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
];
export function functionTex(name: string) {
  return (
    "\\" +
    (["asin", "acos", "atan"].includes(name) ? "arc" + name.slice(1) : name)
  );
}
for (const name of trig) {
  aliases.set(functionTex(name), name);
  aliases.set(functionTex(name).slice(1), name);
}
const matrixOps = ["tr", "det", "logdet", "inv", "diag", "hadamard", "eye"];
const inertOps = [
  "Sum",
  "Prod",
  "Int",
  "Diff",
  "Limit",
  "Hold",
  "piecewise",
  "Subs",
];
const specialUnary = [
  "gamma",
  "loggamma",
  "digamma",
  "trigamma",
  "erf",
  "erfc",
  "lambertw",
];
const funcs = ["sqrt", ...trig, "ln", "log", "exp", "abs", ...specialUnary];
for (const f of funcs) aliases.set("\\" + f, f);
aliases.set("\\Gamma", "gamma");
aliases.set("\\operatorname{erf}", "erf");
aliases.set("\\operatorname{erfc}", "erfc");
aliases.set("\\operatorname{beta}", "beta");
aliases.set("\\infty", "∞");
aliases.set("\\det", "det");
const tokenRe =
  /\\(?:begin|end)\{(?:p|b)?matrix\}|\\\\|\\mathrm\{[ei]\}|\\exponentialE|\\operatorname\{[a-zA-Z]+\}|[a-zA-Z]{2,}(?=\s*(?:\\left\s*)?\()|\s+|\\(?:left|right|,|;|!|quad| )|\\mathbb\{Z\}|\\[a-zA-Z]+|\\\||\d+(?:\.\d+)?|\.\d+|sqrt|sin|cos|exp|abs|log|ln|lambda|alpha|beta|gamma|theta|<=|>=|!=|\|\||./gsu;
type Token = { text: string; start: number; end: number };
export function reservedFunction(name: string) {
  return (
    funcs.includes(name) ||
    inertOps.includes(name) ||
    matrixOps.includes(name) ||
    greek.includes(name) ||
    aliases.has(name) ||
    [
      "frac",
      "in",
      "pi",
      "beta",
      "sum",
      "prod",
      "int",
      "sec",
      "csc",
      "cot",
      "arcsin",
      "arccos",
      "arctan",
    ].includes(name)
  );
}
function tokenize(s: string, declared?: ReadonlySet<string>) {
  if (s.length > 4096)
    throw new Diagnostic("한 수식은 4096자까지 입력할 수 있습니다.", 4096);
  const tokens: Token[] = [];
  const environments: string[] = [];
  for (const m of s.matchAll(tokenRe)) {
    const raw = m[0];
    if (/^\s|^\\(left|right|,|;|!|quad| )$/.test(raw)) continue;
    let text = aliases.get(raw) ?? raw;
    if (raw.startsWith("\\operatorname{"))
      text = aliases.get(raw.slice(14, -1)) ?? raw.slice(14, -1);
    const name = text.replace(/^\\/, "");
    if (
      /^[a-zA-Z]{2,}$/.test(name) &&
      !declared?.has(name) &&
      !funcs.includes(name) &&
      !inertOps.includes(name) &&
      !matrixOps.includes(name) &&
      !greek.includes(name) &&
      !["frac", "in", "beta", "sum", "prod", "int", "infty"].includes(name) &&
      (raw.startsWith("\\operatorname{") ||
        /^\s*(?:\\left\s*)?\(/.test(s.slice(m.index + raw.length)))
    ) {
      throw new Diagnostic(
        name +
          " 함수는 지원하지 않습니다. 곱셈이라면 " +
          [...name].join("*") +
          "*(x)처럼 *를 넣으세요.",
        m.index,
        m.index + raw.length,
      );
    }
    if (raw.startsWith("\\begin{")) {
      environments.push(raw.slice(6));
      text = "[";
    } else if (raw.startsWith("\\end{")) {
      if (environments.pop() !== raw.slice(4))
        throw new Diagnostic(
          "행렬의 시작과 끝을 맞추세요.",
          m.index,
          m.index + raw.length,
        );
      text = "]";
    } else if (environments.length && raw === "&") text = ",";
    else if (environments.length && raw === "\\\\") text = ";";
    tokens.push({
      text,
      start: m.index,
      end: m.index + raw.length,
    });
  }
  if (environments.length)
    throw new Diagnostic("행렬의 끝을 입력하세요.", s.length, s.length);
  tokens.push({ text: "", start: s.length, end: s.length });
  return tokens;
}
const symbol = (t: string) => /^[a-zA-Z]$/.test(t) || greek.includes(t);
const numeric = (t: string) => /^[.\d]/.test(t);
const relations = ["=", "!=", "<", ">", "<=", ">=", "in"];
function node(
  op: string,
  args: Expr[],
  start: number,
  end: number,
  value = "",
): Expr {
  return { op, args, start, end, value };
}
function binary(op: string, a: Expr, b: Expr) {
  return node(op, [a, b], a.start, b.end);
}
export type Dynamics = { time: string; states: string[] };
export function parse(
  source: string,
  field = "source",
  dynamics?: Dynamics,
  declared?: ReadonlySet<string>,
): Expr {
  try {
    return read(source, dynamics, declared);
  } catch (e) {
    if (e instanceof Diagnostic)
      throw new Diagnostic(e.message, e.start, e.end, field);
    if (e instanceof RangeError)
      throw new Diagnostic("수식이 너무 깊습니다.", 0, source.length, field);
    throw e;
  }
}
function read(
  source: string,
  dynamics?: Dynamics,
  declared?: ReadonlySet<string>,
) {
  const tokens = tokenize(source, declared);
  let i = 0;
  let integralDepth = 0;
  const delimiters: string[] = [];
  const peek = () => tokens[i].text;
  const take = () => tokens[i++];
  const eat = (t: string) => peek() === t && !!take();
  function fail(message: string, token = tokens[i]): never {
    throw new Diagnostic(message, token.start, token.end);
  }
  function expect(t: string) {
    if (!eat(t)) fail(t + " 기호가 필요합니다.");
  }
  function group(open: string, close: string, empty?: string) {
    const start = tokens[i].start;
    expect(open);
    if (empty && (!peek() || peek() === close)) fail(empty);
    const e = sum();
    if (empty && peek() === ",") fail(empty);
    expect(close);
    return { ...e, start, end: tokens[i - 1].end };
  }
  function index() {
    const brace = eat("{");
    if (brace) {
      if (!/^[a-zA-Z0-9]+$/.test(peek()) && !greek.includes(peek()))
        fail("첨자를 입력하세요.");
      const value = take().text;
      expect("}");
      return value;
    }
    if (!/^(?:\d+|[a-zA-Z])$/.test(peek())) fail("숫자 또는 문자 첨자가 필요합니다.");
    return take().text;
  }
  function commaArgs(open = "(", close = ")", allowSemicolon = false) {
    expect(open);
    const args: Expr[] = [];
    if (peek() !== close) {
      do {
        args.push(relation());
      } while (eat(",") || (allowSemicolon && eat(";")));
    }
    expect(close);
    return args;
  }
  // MathLive omits braces around single TeX tokens, including both digits of a fraction.
  function argument(message: string): Expr {
    if (peek() === "{") return group("{", "}", message);
    const token = tokens[i];
    if (/^\d+$/.test(token.text)) {
      if (token.text.length === 1) take();
      else
        tokens[i] = {
          ...token,
          text: token.text.slice(1),
          start: token.start + 1,
        };
      return node("num", [], token.start, token.start + 1, token.text[0]);
    }
    if (symbol(token.text)) {
      take();
      return node("sym", [], token.start, token.end, token.text);
    }
    if (constant(token.text) || ["frac", "sqrt"].includes(token.text))
      return primary();
    fail(message);
  }
  function primary(): Expr {
    const { text: t, start, end } = tokens[i];
    if (t === "(" || t === "{") return group(t, t === "(" ? ")" : "}");
    if (numeric(t)) {
      if (t === ".") fail("소수점 뒤에 숫자가 필요합니다.");
      take();
      return node("num", [], start, end, t);
    }
    if (constant(t)) {
      take();
      return node(
        "const",
        [],
        start,
        end,
        t === "π" ? "pi" : t === "ⅈ" ? "i" : "e",
      );
    }
    if (t === "∞") {
      take();
      return node("const", [], start, end, "inf");
    }
    if (t === "\\sum" || t === "\\prod") {
      take();
      const op = t === "\\sum" ? "sum" : "prod";
      expect("_");
      expect("{");
      if (!symbol(peek())) fail("합·곱의 인덱스 기호가 필요합니다.");
      const idxToken = take();
      const idx = node("sym", [], idxToken.start, idxToken.end, idxToken.text);
      expect("=");
      const lo = sum();
      expect("}");
      expect("^");
      const hi = argument("상한을 입력하세요.");
      const body =
        peek() === "(" || peek() === "{" ? primary() : product();
      return node(op, [body, idx, lo, hi], start, body.end);
    }
    if (t === "\\int") {
      take();
      let lo: Expr | undefined;
      let hi: Expr | undefined;
      if (eat("_")) {
        lo = argument("적분 하한을 입력하세요.");
        expect("^");
        hi = argument("적분 상한을 입력하세요.");
      }
      integralDepth++;
      let body: Expr;
      try {
        body = sum();
      } finally {
        integralDepth--;
      }
      if (peek() === "d" && symbol(tokens[i + 1]?.text ?? "")) {
        take();
        const vt = take();
        const v = node("sym", [], vt.start, vt.end, vt.text);
        return node(
          "int",
          lo && hi ? [body, v, lo, hi] : [body, v],
          start,
          vt.end,
        );
      }
      fail("적분 변수를 dx처럼 입력하세요.");
    }
    if (t === "beta" && tokens[i + 1]?.text === "(") {
      take();
      const args = commaArgs("(", ")", false);
      if (args.length !== 2) fail("beta(a, b)는 인수 2개가 필요합니다.");
      return node("beta", args, start, tokens[i - 1].end);
    }
    if (t === "psi" && tokens[i + 1]?.text === "(") {
      take();
      const arg = group("(", ")", "psi(x)처럼 인수를 하나 넣으세요.");
      return node("digamma", [arg], start, arg.end);
    }
    if (t === "gamma" && tokens[i + 1]?.text === "(") {
      take();
      const arg = group("(", ")", "gamma(x)처럼 인수를 하나 넣으세요.");
      return node("gamma", [arg], start, arg.end);
    }
    if (matrixOps.includes(t)) {
      take();
      const args = commaArgs("(", ")", false);
      const endPos = tokens[i - 1].end;
      if (t === "hadamard") {
        if (args.length !== 2)
          fail("hadamard(A, B)는 행렬 인수 2개가 필요합니다.");
        return node("hadamard", args, start, endPos);
      }
      if (args.length !== 1) fail(t + "(A)는 인수 1개가 필요합니다.");
      return node(t, args, start, endPos);
    }
    if (inertOps.includes(t)) {
      take();
      const args = commaArgs("(", ")", false);
      const endPos = tokens[i - 1].end;
      if (t === "Hold") {
        if (args.length !== 1) fail("Hold(식)은 인수 1개가 필요합니다.");
        return node("hold", args, start, endPos);
      }
      if (t === "Sum" || t === "Prod") {
        if (args.length !== 4 || args[1].op !== "sym")
          fail(t + "(식, 인덱스, 시작, 끝) 형식으로 입력하세요.");
        return node(t === "Sum" ? "sum" : "prod", args, start, endPos);
      }
      if (t === "Int") {
        if ((args.length !== 2 && args.length !== 4) || args[1].op !== "sym")
          fail("Int(식, 변수) 또는 Int(식, 변수, 하한, 상한) 형식으로 입력하세요.");
        return node("int", args, start, endPos);
      }
      if (t === "Diff") {
        if ((args.length !== 2 && args.length !== 3) || args[1].op !== "sym")
          fail("Diff(식, 변수, 차수) 형식으로 입력하세요.");
        return node("diff_inert", args, start, endPos);
      }
      if (t === "Limit") {
        if ((args.length !== 3 && args.length !== 4) || args[1].op !== "sym")
          fail("Limit(식, 변수, 접근점) 형식으로 입력하세요.");
        return node("limit", args, start, endPos);
      }
      if (t === "Subs") {
        if (args.length !== 3 || args[1].op !== "sym")
          fail("Subs(식, 변수, 값) 형식으로 입력하세요.");
        return node("subs", args, start, endPos);
      }
      if (t === "piecewise") {
        if (args.length < 2 || args.length % 2 === 0)
          fail("piecewise(식1, 조건1, ..., 기본식) 형식으로 입력하세요.");
        for (let k = 1; k < args.length - 1; k += 2)
          if (!isCondition(args[k]) && args[k].op !== "and")
            fail("piecewise 조건에는 등식 또는 부등식을 입력하세요.");
        return node("piecewise", args, start, endPos);
      }
    }
    if (dynamics?.states.includes(t)) {
      take();
      let order = 0;
      while (["'", "′", "″", "\\prime"].includes(peek()))
        order += take().text === "″" ? 2 : 1;
      if (order > 2) fail("도함수는 2차까지 입력하세요.");
      const arg =
        peek() === "("
          ? group("(", ")")
          : node("sym", [], start, end, dynamics.time);
      const call = node("call", [arg], start, tokens[i - 1].end, t);
      return order
        ? node("prime", [call], start, call.end, String(order))
        : call;
    }
    if (declared?.has(t) && tokens[i + 1]?.text === "(") {
      take();
      const args = commaArgs("(", ")", true);
      return node("invoke", args, start, tokens[i - 1].end, t);
    }
    if (symbol(t)) {
      take();
      const name = t + (eat("_") ? "_" + index() : "");
      return node("sym", [], start, tokens[i - 1].end, name);
    }
    if (t === "frac") {
      take();
      const a = argument("분자를 입력하세요.");
      const b = argument("분모와 닫는 중괄호가 필요합니다.");
      return node("/", [a, b], start, b.end);
    }
    if (funcs.includes(t) && t !== "gamma") {
      take();
      const arg =
        t === "sqrt" && peek() !== "("
          ? argument("제곱근 안의 식을 입력하세요.")
          : group("(", ")", t + "(x)처럼 인수를 하나 넣으세요.");
      return node(t === "log" ? "ln" : t, [arg], start, arg.end);
    }
    if (t === "|" || t === "‖") {
      delimiters.push(t);
      const arg = group(t, t);
      delimiters.pop();
      let norm = "";
      if (t === "‖" && eat("_")) {
        norm = "2";
        const brace = eat("{");
        if (eat("F")) norm = "F";
        else if (!eat("2")) fail("2 또는 F 노름을 선택하세요.");
        if (brace) expect("}");
      }
      return node(
        t === "|" ? "abs" : "norm",
        [arg],
        start,
        tokens[i - 1].end,
        norm,
      );
    }
    if (eat("[")) {
      const values: Expr[] = [];
      let cols = 0;
      do {
        const offset = values.length;
        do {
          values.push(sum());
        } while (eat(","));
        if (cols && cols !== values.length - offset)
          fail("행마다 열 수가 같아야 합니다.");
        cols = values.length - offset;
      } while (eat(";"));
      expect("]");
      return node("matrix", values, start, tokens[i - 1].end, String(cols));
    }
    fail(t ? "지원하지 않는 표기 " + t + "입니다." : "수식이 필요합니다.");
  }
  function power() {
    const base = primary();
    if (!eat("^")) return base;
    if (
      peek() === "T" ||
      (peek() === "{" &&
        tokens[i + 1].text === "T" &&
        tokens[i + 2]?.text === "}")
    ) {
      if (eat("{")) {
        take();
        take();
      } else take();
      return node("transpose", [base], base.start, tokens[i - 1].end);
    }
    const n = unary();
    return binary("^", base, n);
  }
  function nAsToken(n: Expr) {
    return { ...n, text: n.value };
  }
  function unary(): Expr {
    const { start } = tokens[i];
    if (eat("+")) return unary();
    if (eat("-")) {
      const arg = unary();
      return node("neg", [arg], start, arg.end);
    }
    return power();
  }
  function product() {
    let e = unary();
    let openDivision = false;
    while (true) {
      const t = peek();
      if (t === "*" || t === "/" || t === "⊙") {
        take();
        openDivision = t === "/" && !["(", "{"].includes(peek());
        e = binary(t === "⊙" ? "hadamard" : t, e, unary());
      } else if (
        integralDepth > 0 &&
        t === "d" &&
        symbol(tokens[i + 1]?.text ?? "") &&
        !["(", "^", "_"].includes(tokens[i + 2]?.text ?? "")
      ) {
        return e;
      } else if (
        constant(t) ||
        symbol(t) ||
        declared?.has(t) ||
        funcs.includes(t) ||
        t === "beta" ||
        inertOps.includes(t) ||
        matrixOps.includes(t) ||
        ["(", "frac", "[", "\\sum", "\\prod", "\\int"].includes(t) ||
        (["‖", "|"].includes(t) && !delimiters.includes(t))
      ) {
        if (openDivision)
          fail("어디까지 분모인가요? (1/2)x 또는 1/(2x)처럼 괄호를 넣으세요.");
        e = binary("*", e, unary());
      } else return e;
    }
  }
  function sum() {
    let e = product();
    while (peek() === "+" || peek() === "-")
      e = binary(take().text, e, product());
    return e;
  }
  function relation(): Expr {
    let a = sum();
    const checks: Expr[] = [];
    while (relations.includes(peek())) {
      const op = take().text;
      if (op === "in") {
        if (!eat("ℤ") && !eat("Z")) fail("정수 집합 ℤ를 입력하세요.");
        checks.push(node("integer", [a], a.start, tokens[i - 1].end));
        break;
      }
      const b = sum();
      checks.push(binary(op, a, b));
      a = b;
    }
    return checks.length > 1
      ? node("and", checks, checks[0].start, checks[checks.length - 1].end)
      : (checks[0] ?? a);
  }
  const result = relation();
  if (peek()) fail("예상하지 못한 기호 " + peek() + "입니다.");
  function depth(e: Expr, n: number) {
    if (n > 64) fail("수식을 64단계 이하로 나누세요.", nAsToken(e));
    for (const child of e.args) depth(child, n + 1);
  }
  depth(result, 0);
  return result;
}
export function items(e: Expr): Expr[] {
  return e.op === "and" ? e.args : [e];
}
export function isCondition(e: Expr) {
  return relations.includes(e.op) || e.op === "integer";
}
export function names(es: Expr[]) {
  const set = new Set<string>();
  function visit(e: Expr, bound: Set<string>) {
    if (e.op === "sym") {
      if (!bound.has(e.value)) set.add(e.value);
      return;
    }
    if (
      (e.op === "sum" ||
        e.op === "prod" ||
        e.op === "int" ||
        e.op === "limit" ||
        e.op === "subs") &&
      e.args[1]?.op === "sym"
    ) {
      const inner = new Set(bound);
      inner.add(e.args[1].value);
      visit(e.args[0], inner);
      for (const extra of e.args.slice(2)) visit(extra, bound);
      return;
    }
    for (const child of e.args) visit(child, bound);
  }
  for (const e of es) visit(e, new Set());
  return [...set];
}
export function display(name: string) {
  const [base, index] = name.split("_");
  return (
    (base === "pi"
      ? "\\varpi "
      : greek.includes(base)
        ? "\\" + base + " "
        : base) + (index ? "_{" + index + "}" : "")
  );
}
export function tex(e: Expr, parent = 0): string {
  const {
    op,
    args: [a, b],
    value,
  } = e;
  const p = isCondition(e)
    ? 0
    : ((
        {
          "+": 1,
          "-": 1,
          "*": 2,
          "/": 2,
          neg: 3,
          "^": 4,
          transpose: 4,
        } as Record<string, number>
      )[op] ?? 5);
  let out = "";
  switch (op) {
    case "const":
      if (value === "i") return "\\mathrm{i}";
      if (value === "inf") return "\\infty ";
      return value === "pi" ? "\\pi " : "\\mathrm{e}";
    case "hold":
      return "\\operatorname{Hold}\\left(" + tex(a) + "\\right)";
    case "sum":
    case "prod":
      return (
        (op === "sum" ? "\\sum" : "\\prod") +
        "_{" +
        tex(b) +
        "=" +
        tex(e.args[2]) +
        "}^{" +
        tex(e.args[3]) +
        "}" +
        tex(a, 2)
      );
    case "int":
      return (
        "\\int" +
        (e.args.length === 4
          ? "_{" + tex(e.args[2]) + "}^{" + tex(e.args[3]) + "}"
          : "") +
        tex(a, 1) +
        "\\,d" +
        tex(b)
      );
    case "diff_inert": {
      const n = e.args[2] ? tex(e.args[2]) : "";
      const sup = n && n !== "1" ? "^{" + n + "}" : "";
      return (
        "\\frac{\\partial" +
        sup +
        "}{\\partial " +
        tex(b) +
        sup +
        "}\\left(" +
        tex(a) +
        "\\right)"
      );
    }
    case "limit":
      return (
        "\\lim_{" +
        tex(b) +
        "\\to " +
        tex(e.args[2]) +
        (e.args[3]?.op === "num" && Number(e.args[3].value) !== 0
          ? Number(e.args[3].value) > 0
            ? "^{+}"
            : "^{-}"
          : "") +
        "}" +
        tex(a, 2)
      );
    case "subs":
      return (
        "\\left." + tex(a) + "\\right|_{" + tex(b) + "=" + tex(e.args[2]) + "}"
      );
    case "tr":
      return "\\operatorname{tr}\\left(" + tex(a) + "\\right)";
    case "det":
      return "\\det\\left(" + tex(a) + "\\right)";
    case "logdet":
      return "\\ln\\det\\left(" + tex(a) + "\\right)";
    case "inv":
      return "{" + tex(a, 5) + "}^{-1}";
    case "diag":
      return "\\operatorname{diag}\\left(" + tex(a) + "\\right)";
    case "eye":
      return "I_{" + tex(a) + "}";
    case "hadamard":
      out = tex(a, 2) + "\\odot " + tex(b, 2);
      break;
    case "piecewise": {
      const rows: string[] = [];
      for (let k = 0; k < e.args.length - 1; k += 2)
        rows.push(tex(e.args[k]) + " & \\text{if } " + tex(e.args[k + 1]));
      rows.push(tex(e.args[e.args.length - 1]) + " & \\text{otherwise}");
      return "\\begin{cases}" + rows.join("\\\\") + "\\end{cases}";
    }
    case "num":
      return value;
    case "invoke":
      return (
        (value.length === 1 ? value : "\\operatorname{" + value + "}") +
        "\\left(" +
        e.args.map((arg) => tex(arg)).join(",") +
        "\\right)"
      );
    case "call":
      return value + "\\left(" + tex(a) + "\\right)";
    case "prime":
      return (
        a.value +
        "'".repeat(Number(value)) +
        "\\left(" +
        tex(a.args[0]) +
        "\\right)"
      );
    case "sym":
      return display(value);
    case "/":
      return "\\frac{" + tex(a) + "}{" + tex(b) + "}";
    case "^":
      out = "{" + tex(a, 5) + "}^{" + tex(b) + "}";
      break;
    case "neg":
      out = "-" + tex(a, p);
      break;
    case "sqrt":
      return "\\sqrt{" + tex(a) + "}";
    case "abs":
      return "\\left|" + tex(a) + "\\right|";
    case "norm":
      return (
        "\\left\\|" + tex(a) + "\\right\\|" + (value ? "_{" + value + "}" : "")
      );
    case "transpose":
      out = tex(a, p) + "^T";
      break;
    case "matrix":
      return (
        "\\begin{pmatrix}" +
        e.args
          .map((x, i) => (i ? (i % Number(value) ? "&" : "\\\\") : "") + tex(x))
          .join("") +
        "\\end{pmatrix}"
      );
    case "integer":
      return tex(a) + "\\in\\mathbb{Z}";
    case "and":
      return e.args.map((x) => tex(x)).join(",\\;");
    case "gamma":
      return "\\Gamma\\left(" + tex(a) + "\\right)";
    case "loggamma":
      return "\\ln\\Gamma\\left(" + tex(a) + "\\right)";
    case "digamma":
      return "\\psi\\left(" + tex(a) + "\\right)";
    case "trigamma":
      return "\\psi_1\\left(" + tex(a) + "\\right)";
    case "beta":
      return "\\operatorname{B}\\left(" + tex(a) + "," + tex(b) + "\\right)";
    case "erf":
    case "erfc":
      return "\\operatorname{" + op + "}\\left(" + tex(a) + "\\right)";
    case "lambertw":
      return "W\\left(" + tex(a) + "\\right)";
    default:
      if (funcs.includes(op))
        return functionTex(op) + "\\left(" + tex(a) + "\\right)";
      out =
        tex(a, p) +
        ({ "*": "\\cdot ", "!=": "\\ne ", "<=": "\\le ", ">=": "\\ge " }[op] ??
          op) +
        tex(b, p + Number(op === "-"));
  }
  return p < parent ? "\\left(" + out + "\\right)" : out;
}
