"""Only construct expressions from the parser's closed operator vocabulary."""

import sympy as s
from sympy.core.relational import Relational
from sympy.printing.latex import LatexPrinter


class Unsupported(ValueError):
  pass


class MathPrinter(LatexPrinter):
  def _print(self, expr, **kwargs):
    if expr is s.E:
      return r"\mathrm{e}"
    return super()._print(expr, **kwargs)


def latex(value):
  return MathPrinter(
    {
      "mat_delim": "(",
      "mat_str": "matrix",
      "ln_notation": True,
      "symbol_names": {symbol("pi"): r"\varpi"},
    }
  ).doprint(value)


def inline(expr):
  return "$" + latex(expr) + "$"


def symbol(name):
  return s.Symbol(name, real=True)


def source(x):
  """Round-trip syntax is deliberately smaller than the display language."""
  if x is s.pi:
    return r"\pi"
  if x is s.E:
    return r"\mathrm{e}"
  if isinstance(x, s.Transpose):
    return "(" + source(x.arg) + ")^T"
  if isinstance(x, (s.Symbol, s.MatrixSymbol)):
    base, _, index = x.name.partition("_")
    if base == "pi":
      base = "varpi"
    return (base if len(base) == 1 else "\\" + base) + ("_" + index if index else "")
  if isinstance(x, s.Integer):
    return str(x)
  if isinstance(x, s.Rational):
    return f"({x.p}/{x.q})"
  if isinstance(x, s.MatrixBase):
    return "[" + ";".join(",".join(source(v) for v in row) for row in x.tolist()) + "]"
  if isinstance(x, s.Contains) and x.args[1] == s.Integers:
    return source(x.args[0]) + "∈ℤ"
  if isinstance(x, Relational):
    return source(x.lhs) + x.rel_op.replace("==", "=") + source(x.rhs)
  if isinstance(x, s.MatAdd):
    return "(" + "+".join(map(source, x.args)) + ")"
  if isinstance(x, s.MatMul):
    return "(" + "*".join(map(source, x.args)) + ")"
  if isinstance(x, (s.Add, s.Mul)):
    return "(" + ("+" if x.is_Add else "*").join(map(source, x.args)) + ")"
  if isinstance(x, s.Pow):
    base, expo = x.args
    if expo.is_Integer:
      return "(" + source(base) + ")^(" + str(expo) + ")"
    if expo.is_Rational and expo.q == 2:
      return "sqrt(" + source(base) + ")^(" + str(expo.p) + ")"
  for fn, name in [
    (s.sin, "sin"),
    (s.cos, "cos"),
    (s.log, "ln"),
    (s.Abs, "abs"),
    (s.exp, "exp"),
  ]:
    if x.func == fn:
      return name + "(" + source(x.args[0]) + ")"
  raise Unsupported("이 결과는 지원 문법 밖에 있어 표시만 가능합니다.")


def values(*pairs):
  out = []
  for label, x in pairs:
    try:
      text = source(x)
      if len(text) <= 4096:
        out.append(
          {"id": "v" + str(len(out)), "label": label, "latex": latex(x), "source": text}
        )
    except Unsupported:
      continue
  return out


def condition(origin, test):
  return {"origin": origin, "latex": latex(test), "source": source(test)}


def row(answer, label="", guards=(), choices=(), status="expression", **extra):
  conditions = []
  for origin, test in guards:
    if test is s.true:
      continue
    item = condition(origin, test)
    if item not in conditions:
      conditions.append(item)
  return dict(
    answer=answer,
    label=label,
    conditions=conditions,
    values=list(choices),
    status=status,
    **extra,
  )


def result(title, rows, proof=(), kind="expression", **extra):
  return dict(
    title=title,
    rows=[dict(r, id="r" + str(i)) for i, r in enumerate(rows)],
    proof=list(dict.fromkeys(proof)),
    kind=kind,
    **extra,
  )


def normalized(test):
  if test in (s.true, s.false):
    return test
  if isinstance(test, s.Unequality) and len(test.free_symbols) == 1:
    x = next(iter(test.free_symbols))
    expr = test.lhs - test.rhs
    if expr.is_polynomial(x) and s.degree(expr, x) == 1:
      return s.Ne(x, s.solve(expr, x)[0])
  if isinstance(test, Relational) and test.lhs.is_number and not test.rhs.is_number:
    return test.reversed
  return test


class Reader:
  def __init__(self, table=None):
    self.guards = []
    self.table = table or {}

  def guard(self, test, origin="domain"):
    if test is not s.true:
      self.guards.append((origin, normalized(test)))

  def read(self, e):
    op = e["op"]
    v = e["value"]
    if op == "sym":
      return self.table.get(v, symbol(v))
    if op == "const":
      if v == "pi":
        return s.pi
      if v == "e":
        return s.E
      raise Unsupported("지원하지 않는 상수입니다.")
    if op == "num":
      return s.Rational(v)
    args = [self.read(child) for child in e["args"]]
    a = args[0]
    if op == "matrix":
      cols = int(v)
      return s.ImmutableMatrix(len(args) // cols, cols, args)
    if op == "neg":
      return -a
    if op == "integer":
      return s.Contains(a, s.Integers)
    if op == "ln":
      self.guard(s.Gt(a, 0))
    if op == "sqrt":
      self.guard(s.Ge(a, 0))
    unary = {
      "sin": s.sin,
      "cos": s.cos,
      "ln": s.log,
      "exp": s.exp,
      "sqrt": s.sqrt,
      "abs": s.Abs,
    }
    if op in unary:
      return unary[op](a)
    if op == "transpose":
      if not a.is_Matrix:
        raise Unsupported("전치할 행렬이나 열벡터를 지정하세요.")
      return a.T
    if op == "norm":
      if not a.is_Matrix:
        raise Unsupported("노름의 벡터 또는 행렬 크기를 지정하세요.")
      return s.sqrt(s.trace(a.T * a))
    b = args[1]
    if op == "+":
      return a + b
    if op == "-":
      return a - b
    if op == "*":
      return a * b
    if op == "/":
      self.guard(s.Ne(b, 0))
      return a / b
    if op == "^":
      if b < 0:
        self.guard(s.Ne(a, 0))
      if b.is_Integer and abs(b) > 1000000:
        raise Unsupported("지수의 절댓값을 100만 이하로 줄이세요.")
      return a**b
    rel = {"=": s.Eq, "!=": s.Ne, "<": s.Lt, ">": s.Gt, "<=": s.Le, ">=": s.Ge}
    if op in rel:
      return rel[op](a, b)
    raise Unsupported("지원하지 않는 연산입니다.")


def substitute(expr, bindings):
  return expr.xreplace(bindings) if bindings else expr


def invalid(expr):
  return expr.has(s.zoo, s.nan, s.oo, -s.oo, s.I)


def checked(guards, bindings):
  pending = []
  proof = []
  for origin, test in guards:
    try:
      new = normalized(s.simplify(substitute(test, bindings)))
    except (TypeError, ValueError):
      new = s.false
    if new is s.false:
      undefined = origin == "domain"
      message = "정의되지 않음" if undefined else "선택한 답의 조건을 만족하지 않습니다"
      detail = inline(test)
      if bindings:
        detail += " · " + ", ".join(inline(k) + "=" + inline(v) for k, v in bindings.items())
      return result(
        message,
        [row("", message, status="undefined" if undefined else "inapplicable")],
        [detail + " 조건 위반"],
      )
    if new is s.true:
      if bindings:
        proof.append(inline(test) + " 조건 충족")
    else:
      pending.append((origin, new))
  return pending, proof


def assumptions(guards):
  facts = []
  for _, test in guards:
    if not isinstance(test, Relational):
      continue
    diff = test.lhs - test.rhs
    predicate = {
      "<": s.Q.negative,
      ">": s.Q.positive,
      ">=": s.Q.nonnegative,
      "<=": s.Q.nonpositive,
      "!=": s.Q.nonzero,
      "==": s.Q.zero,
    }[test.rel_op]
    facts.append(predicate(diff))
  return s.And(*facts)
