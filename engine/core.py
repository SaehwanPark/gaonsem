"""Only construct expressions from the parser's closed operator vocabulary."""

import sympy as s
from sympy.core.relational import Relational
from sympy.printing.latex import LatexPrinter


class Unsupported(ValueError):
  pass


class Held(s.Function):
  """User-requested unevaluated expression, distinct from engine-unevaluated."""

  def doit(self, deep=True, **hints):
    inner = self.args[0]
    return inner.doit(**hints) if deep else inner

  def _latex(self, printer):
    return r"\operatorname{Hold}\left(" + printer._print(self.args[0]) + r"\right)"


INERT_TYPES = (
  s.Sum,
  s.Product,
  s.Integral,
  s.Derivative,
  s.Limit,
  s.Subs,
  Held,
  s.UnevaluatedExpr,
)


def is_undefined_call(expr):
  return isinstance(expr, s.Function) and isinstance(
    expr.func, s.core.function.UndefinedFunction
  )


def has_inert(expr):
  return isinstance(expr, s.Basic) and expr.has(*INERT_TYPES)


def has_held(expr):
  return isinstance(expr, s.Basic) and expr.has(Held, s.UnevaluatedExpr)


def has_unresolved_derivative(expr):
  if not isinstance(expr, s.Basic):
    return False
  for d in expr.atoms(s.Derivative):
    if not is_undefined_call(d.expr) and not (
      isinstance(d.expr, s.Subs) and is_undefined_call(d.expr.expr)
    ):
      return True
  return False


class MathPrinter(LatexPrinter):
  def _print(self, expr, **kwargs):
    if expr is s.I:
      return r"\mathrm{i}"
    if expr is s.E:
      return r"\mathrm{e}"
    return super()._print(expr, **kwargs)

  def _print_Determinant(self, expr):
    return r"\det\left(" + self._print(expr.arg) + r"\right)"

  def _print_log(self, expr):
    if isinstance(expr.args[0], s.Determinant):
      return r"\ln\det\left(" + self._print(expr.args[0].arg) + r"\right)"
    return super()._print_log(expr)

  def _print_loggamma(self, expr):
    return r"\ln\Gamma\left(" + self._print(expr.args[0]) + r"\right)"

  def _print_polygamma(self, expr):
    order, arg = expr.args
    if order == 0:
      return r"\psi\left(" + self._print(arg) + r"\right)"
    if order == 1:
      return r"\psi_{1}\left(" + self._print(arg) + r"\right)"
    return super()._print_polygamma(expr)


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
  if x is s.I:
    return r"\mathrm{i}"
  if x is s.pi:
    return r"\pi"
  if x is s.E:
    return r"\mathrm{e}"
  if x is s.oo:
    return r"\infty"
  if x is -s.oo:
    return r"-\infty"
  if isinstance(x, (Held, s.UnevaluatedExpr)):
    return r"\operatorname{Hold}(" + source(x.args[0]) + ")"
  if isinstance(x, s.Indexed):
    return (
      source(x.base.label if hasattr(x.base, "label") else x.base) + "_" + source(x.indices[0])
    )
  if isinstance(x, s.Sum) and len(x.limits) == 1:
    k, a, b = x.limits[0]
    return (
      r"\sum_{"
      + source(k)
      + "="
      + source(a)
      + "}^{"
      + source(b)
      + "}("
      + source(x.function)
      + ")"
    )
  if isinstance(x, s.Product) and len(x.limits) == 1:
    k, a, b = x.limits[0]
    return (
      r"\prod_{"
      + source(k)
      + "="
      + source(a)
      + "}^{"
      + source(b)
      + "}("
      + source(x.function)
      + ")"
    )
  if isinstance(x, s.Integral) and len(x.limits) == 1:
    lim = x.limits[0]
    if len(lim) == 3:
      return (
        r"\operatorname{Int}("
        + source(x.function)
        + ","
        + source(lim[0])
        + ","
        + source(lim[1])
        + ","
        + source(lim[2])
        + ")"
      )
    return r"\operatorname{Int}(" + source(x.function) + "," + source(lim[0]) + ")"
  if isinstance(x, s.Derivative):
    out = source(x.expr)
    for var, count in x.variable_count:
      if count == 1:
        out = r"\operatorname{Diff}(" + out + "," + source(var) + ")"
      else:
        out = r"\operatorname{Diff}(" + out + "," + source(var) + "," + str(count) + ")"
    return out
  if isinstance(x, s.Limit):
    body, var, point, direction = x.args
    d = str(direction)
    if d == "+-":
      return (
        r"\operatorname{Limit}(" + source(body) + "," + source(var) + "," + source(point) + ")"
      )
    code = "1" if d == "+" else "-1"
    return (
      r"\operatorname{Limit}("
      + source(body)
      + ","
      + source(var)
      + ","
      + source(point)
      + ","
      + code
      + ")"
    )
  if isinstance(x, s.Subs):
    out = x.expr
    for var, val in zip(x.variables, x.point, strict=True):
      out = (
        r"\operatorname{Subs}("
        + (out if isinstance(out, str) else source(out))
        + ","
        + source(var)
        + ","
        + source(val)
        + ")"
      )
    return out
  if isinstance(x, s.Piecewise):
    parts = []
    default = None
    for expr_i, cond_i in x.args:
      if cond_i is s.true:
        default = expr_i
      else:
        parts.append(source(expr_i))
        parts.append(source(cond_i))
    if default is None:
      raise Unsupported("조건이 모두 열거되지 않은 piecewise 식은 표시만 가능합니다.")
    parts.append(source(default))
    return r"\operatorname{piecewise}(" + ",".join(parts) + ")"
  if is_undefined_call(x):
    return x.func.__name__ + "(" + ",".join(map(source, x.args)) + ")"
  if isinstance(x, s.Inverse):
    return "inv(" + source(x.arg) + ")"
  if isinstance(x, s.Trace):
    return "tr(" + source(x.arg) + ")"
  if isinstance(x, s.Determinant):
    return "det(" + source(x.arg) + ")"
  if isinstance(x, s.Identity):
    return "eye(" + source(x.rows) + ")"
  if isinstance(x, s.HadamardProduct):
    out = source(x.args[0])
    for arg in x.args[1:]:
      out = "hadamard(" + out + "," + source(arg) + ")"
    return out
  if isinstance(x, s.log) and isinstance(x.args[0], s.Determinant):
    return "logdet(" + source(x.args[0].arg) + ")"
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
  if isinstance(x, (s.Pow, OddPower)):
    base, expo = x.args
    if expo.is_Integer:
      return "(" + source(base) + ")^(" + str(expo) + ")"
    if expo.is_Rational and expo.q == 2:
      return "sqrt(" + source(base) + ")^(" + str(expo.p) + ")"
    return "(" + source(base) + ")^(" + source(expo) + ")"
  if isinstance(x, s.polygamma) and len(x.args) == 2:
    order, arg = x.args
    if order == 0:
      return "digamma(" + source(arg) + ")"
    if order == 1:
      return "trigamma(" + source(arg) + ")"
  if isinstance(x, s.beta):
    return "beta(" + source(x.args[0]) + "," + source(x.args[1]) + ")"
  for name, fn in UNARY.items():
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


class OddPower(s.Function):
  """Real rational power with odd denominator, including after substitution."""

  @classmethod
  def eval(cls, base, exponent):
    if exponent.is_Integer or base.is_nonnegative:
      return base**exponent
    if base.is_negative:
      return (-1) ** int(exponent.p % 2) * (-base) ** exponent

  def fdiff(self, argindex=1):
    base, exponent = self.args
    return exponent * OddPower(base, exponent - 1)

  def _latex(self, printer):
    base, exponent = self.args
    return r"\left(" + printer._print(base) + r"\right)^{" + printer._print(exponent) + "}"


UNARY = {
  "sin": s.sin,
  "cos": s.cos,
  "ln": s.log,
  "exp": s.exp,
  "sqrt": s.sqrt,
  "abs": s.Abs,
  "tan": s.tan,
  "asin": s.asin,
  "acos": s.acos,
  "atan": s.atan,
  "sinh": s.sinh,
  "cosh": s.cosh,
  "tanh": s.tanh,
  "gamma": s.gamma,
  "loggamma": s.loggamma,
  "digamma": s.digamma,
  "trigamma": lambda z: s.polygamma(1, z),
  "erf": s.erf,
  "erfc": s.erfc,
  "lambertw": s.LambertW,
}
PRINCIPAL = {"asin": "[−π/2, π/2]", "acos": "[0, π]", "atan": "(−π/2, π/2)"}


class Reader:
  def __init__(self, table=None, complex_mode=False):
    self.complex_mode = complex_mode
    self.guards = []
    self.notes = []
    self.table = table or {}
    self.bound = {}

  def guard(self, test, origin="domain"):
    if test is not s.true:
      self.guards.append((origin, normalized(test)))

  def _with_bound(self, name, sym_obj, reader_fn):
    prev = self.bound.get(name)
    self.bound[name] = sym_obj
    try:
      return reader_fn()
    finally:
      if prev is None:
        self.bound.pop(name, None)
      else:
        self.bound[name] = prev

  def read(self, e):
    op = e["op"]
    v = e["value"]
    if op == "sym":
      if v in self.bound:
        return self.bound[v]
      if "_" in v:
        base, idx_name = v.split("_", 1)
        if idx_name in self.bound:
          return s.IndexedBase(base, real=not self.complex_mode)[self.bound[idx_name]]
      return self.table.get(v, s.Symbol(v, complex=True) if self.complex_mode else symbol(v))
    if op == "const":
      if v == "i" and self.complex_mode:
        return s.I
      if v == "pi":
        return s.pi
      if v == "e":
        return s.E
      if v == "inf":
        return s.oo
      raise Unsupported("지원하지 않는 상수입니다.")
    if op == "num":
      return s.Rational(v)
    if op == "invoke":
      args = [self.read(child) for child in e["args"]]
      fn = s.Function(v) if self.complex_mode else s.Function(v, real=True)
      return fn(*args)
    if op == "hold":
      return Held(self.read(e["args"][0]))
    if op in ("sum", "prod"):
      body_node, idx_node, lo_node, hi_node = e["args"]
      idx_name = idx_node["value"]
      lo = self.read(lo_node)
      hi = self.read(hi_node)
      if idx_name in {sym.name for sym in lo.free_symbols | hi.free_symbols}:
        raise Unsupported("합·곱의 경계에 바인딩 인덱스를 사용할 수 없습니다.")
      idx_sym = s.Symbol(idx_name, integer=True)
      body = self._with_bound(idx_name, idx_sym, lambda: self.read(body_node))
      return (
        s.Sum(body, (idx_sym, lo, hi)) if op == "sum" else s.Product(body, (idx_sym, lo, hi))
      )
    if op == "int":
      body_node, var_node = e["args"][:2]
      var_name = var_node["value"]
      var_sym = self.table.get(
        var_name, s.Symbol(var_name, complex=True) if self.complex_mode else symbol(var_name)
      )
      body = self._with_bound(var_name, var_sym, lambda: self.read(body_node))
      if len(e["args"]) == 4:
        lo = self.read(e["args"][2])
        hi = self.read(e["args"][3])
        return s.Integral(body, (var_sym, lo, hi))
      return s.Integral(body, var_sym)
    if op == "diff_inert":
      body_node, var_node = e["args"][:2]
      var_sym = self.read(var_node)
      order = self.read(e["args"][2]) if len(e["args"]) == 3 else s.S.One
      if not order.is_Integer or order < 1:
        raise Unsupported("미분 차수는 양의 정수여야 합니다.")
      body = self.read(body_node)
      return s.Derivative(body, (var_sym, int(order)), evaluate=False)
    if op == "limit":
      body_node, var_node, pt_node = e["args"][:3]
      var_name = var_node["value"]
      var_sym = self.table.get(var_name, symbol(var_name))
      pt = self.read(pt_node)
      body = self._with_bound(var_name, var_sym, lambda: self.read(body_node))
      direction = "+-"
      if len(e["args"]) == 4:
        code = self.read(e["args"][3])
        if code == 1:
          direction = "+"
        elif code == -1:
          direction = "-"
      return s.Limit(body, var_sym, pt, dir=direction)
    if op == "subs":
      body_node, var_node, val_node = e["args"]
      var_name = var_node["value"]
      var_sym = self.table.get(var_name, symbol(var_name))
      val = self.read(val_node)
      body = self._with_bound(var_name, var_sym, lambda: self.read(body_node))
      return s.Subs(body, var_sym, val)
    if op == "piecewise":
      pairs = []
      raw = e["args"]
      for k in range(0, len(raw) - 1, 2):
        pairs.append((self.read(raw[k]), self.read(raw[k + 1])))
      pairs.append((self.read(raw[-1]), s.true))
      return s.Piecewise(*pairs)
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
      self.guard(s.Ne(a, 0) if self.complex_mode else s.Gt(a, 0))
    if op == "sqrt" and not self.complex_mode:
      self.guard(s.Ge(a, 0))
    if op in PRINCIPAL:
      self.notes.append(op + " 주값 범위 " + PRINCIPAL[op] + " · 라디안")
    if op in ("asin", "acos") and not self.complex_mode:
      self.guard(s.Ge(a, -1))
      self.guard(s.Le(a, 1))
    if op == "tan":
      self.guard(s.Ne(s.cos(a), 0))
    if op == "loggamma" and not self.complex_mode:
      self.guard(s.Gt(a, 0))
    if op in ("gamma", "digamma", "trigamma") and not self.complex_mode:
      self.guard(s.Gt(a, 0), "assumption")
      self.notes.append(
        "실수 감마·폴리감마 함수는 양수 영역(또는 비양의 정수 제외)에서 정의됩니다."
      )
    if op == "lambertw" and not self.complex_mode:
      self.guard(s.Ge(a, -1 / s.E))
      self.notes.append("실수 주가지 Lambert W₀(x)는 x ≥ −1/e에서 정의됩니다.")
    if op == "beta":
      b = args[1]
      if not self.complex_mode:
        self.guard(s.Gt(a, 0))
        self.guard(s.Gt(b, 0))
      return s.beta(a, b)
    if op in UNARY:
      return UNARY[op](a)
    if op == "tr":
      if not a.is_Matrix or a.rows != a.cols:
        raise Unsupported("대각합(tr)은 정방행렬이 필요합니다.")
      return s.trace(a) if isinstance(a, s.MatrixBase) else s.Trace(a)
    if op == "det":
      if not a.is_Matrix or a.rows != a.cols:
        raise Unsupported("행렬식(det)은 정방행렬이 필요합니다.")
      return a.det() if isinstance(a, s.MatrixBase) else s.Determinant(a)
    if op == "logdet":
      if not a.is_Matrix or a.rows != a.cols:
        raise Unsupported("로그행렬식(logdet)은 정방행렬이 필요합니다.")
      det_expr = a.det() if isinstance(a, s.MatrixBase) else s.Determinant(a)
      self.guard(s.Gt(det_expr, 0), "assumption")
      return s.log(det_expr)
    if op == "inv":
      if not a.is_Matrix or a.rows != a.cols:
        raise Unsupported("역행렬은 정방행렬이 필요합니다.")
      if isinstance(a, s.MatrixBase):
        if a.det() == 0:
          raise Unsupported("특이행렬이라 역행렬이 존재하지 않습니다.")
        return a.inv()
      return s.Inverse(a)
    if op == "diag":
      if not a.is_Matrix:
        raise Unsupported("diag에 벡터 또는 정방행렬을 지정하세요.")
      if isinstance(a, s.MatrixBase):
        if a.cols == 1:
          return s.diag(*a)
        if a.rows == a.cols:
          return s.Matrix([a[i, i] for i in range(a.rows)])
      return s.DiagonalOf(a) if a.rows == a.cols else s.Function("diag")(a)
    if op == "eye":
      dim = int(a) if a.is_Integer else a
      return s.Identity(dim)
    if op == "hadamard":
      b = args[1]
      if not a.is_Matrix or not b.is_Matrix or a.shape != b.shape:
        raise Unsupported("성분별 곱(hadamard)은 같은 크기의 두 행렬이 필요합니다.")
      if isinstance(a, s.MatrixBase) and isinstance(b, s.MatrixBase):
        return a.multiply_elementwise(b)
      return s.HadamardProduct(a, b)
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
    if op == "^" and a.is_Matrix:
      if b == -1:
        if a.rows != a.cols:
          raise Unsupported("역행렬은 정방행렬이 필요합니다.")
        if isinstance(a, s.MatrixBase):
          if a.det() == 0:
            raise Unsupported("특이행렬이라 역행렬이 존재하지 않습니다.")
          return a.inv()
        return s.Inverse(a)
      raise Unsupported("행렬 거듭제곱은 역행렬 A^{-1}을 지원합니다.")
    if op == "^" and self.complex_mode:
      if b.is_negative:
        self.guard(s.Ne(a, 0))
      if b.is_Rational and max(abs(b.p), b.q) > 1000000:
        raise Unsupported("지수를 줄이세요.")
      return a**b
    if op == "^":
      if b.is_integer and not b.is_number:
        return a**b
      if b.is_Rational:
        if abs(b.p) > 1000000 or b.q > 1000000:
          raise Unsupported("지수의 분자와 분모를 100만 이하로 줄이세요.")
        if b.is_negative:
          self.guard(s.Ne(a, 0))
        if b.is_zero:
          self.notes.append("다항식의 빈 곱 규약으로 0⁰을 포함한 0제곱을 1로 둡니다.")
        if b.q % 2 == 0:
          self.guard(s.Ge(a, 0))
        elif b.q != 1:
          self.notes.append("약분한 지수의 분모가 홀수이므로 실수 근을 사용합니다.")
          return OddPower(a, b)
      else:
        self.guard(s.Gt(a, 0), "branch")
        self.notes.append("일반 지수는 양수 밑에서 exp(지수 × ln(밑))로 계산합니다.")
      return a**b
    rel = {"=": s.Eq, "!=": s.Ne, "<": s.Lt, ">": s.Gt, "<=": s.Le, ">=": s.Ge}
    if op in rel:
      return rel[op](a, b)
    raise Unsupported("지원하지 않는 연산입니다.")


def _fresh_symbol(base_sym, forbidden):
  root = base_sym.name.split("_", 1)[0]
  forbidden_names = {sym.name for sym in forbidden}
  i = 1
  while True:
    name = f"{root}_{i}"
    if name not in forbidden_names:
      return s.Symbol(name, **base_sym.assumptions0)
    i += 1


def _free_in(expr):
  return expr.free_symbols if isinstance(expr, s.Basic) else set()


def _substitute_with_alpha(expr, bindings):
  """Capture-avoiding substitution with alpha-renaming for bound variables."""
  if not bindings or not isinstance(expr, s.Basic):
    return expr
  if isinstance(expr, s.Symbol):
    return bindings.get(expr, expr)
  if isinstance(expr, (s.Sum, s.Product)):
    body = expr.function
    new_limits = []
    inner_bindings = dict(bindings)
    # Process outer limits first; limit bounds are evaluated outside their own variable.
    for var, lo, hi in expr.limits:
      new_lo = _substitute_with_alpha(lo, inner_bindings)
      new_hi = _substitute_with_alpha(hi, inner_bindings)
      inner_bindings = {k: v for k, v in inner_bindings.items() if k.name != var.name}
      free_repl = (
        set().union(*(_free_in(v) for v in inner_bindings.values()))
        if inner_bindings
        else set()
      )
      free_repl_names = {sym.name for sym in free_repl}
      body_free_names = {sym.name for sym in _free_in(body)}
      if var.name in free_repl_names and any(k.name in body_free_names for k in inner_bindings):
        forbidden = _free_in(body) | free_repl | set(inner_bindings.keys()) | {var}
        fresh = _fresh_symbol(var, forbidden)
        body = _substitute_with_alpha(body, {var: fresh})
        var = fresh
      new_limits.append((var, new_lo, new_hi))
    new_body = _substitute_with_alpha(body, inner_bindings)
    cls = s.Sum if isinstance(expr, s.Sum) else s.Product
    return cls(new_body, *new_limits)
  if isinstance(expr, s.Integral):
    body = expr.function
    new_limits = []
    inner_bindings = dict(bindings)
    for lim in expr.limits:
      var = lim[0]
      if len(lim) == 3:
        new_lo = _substitute_with_alpha(lim[1], inner_bindings)
        new_hi = _substitute_with_alpha(lim[2], inner_bindings)
        inner_bindings = {k: v for k, v in inner_bindings.items() if k.name != var.name}
        free_repl = (
          set().union(*(_free_in(v) for v in inner_bindings.values()))
          if inner_bindings
          else set()
        )
        free_repl_names = {sym.name for sym in free_repl}
        body_free_names = {sym.name for sym in _free_in(body)}
        if var.name in free_repl_names and any(
          k.name in body_free_names for k in inner_bindings
        ):
          forbidden = _free_in(body) | free_repl | set(inner_bindings.keys()) | {var}
          fresh = _fresh_symbol(var, forbidden)
          body = _substitute_with_alpha(body, {var: fresh})
          var = fresh
        new_limits.append((var, new_lo, new_hi))
      else:
        inner_bindings = {k: v for k, v in inner_bindings.items() if k.name != var.name}
        free_repl = (
          set().union(*(_free_in(v) for v in inner_bindings.values()))
          if inner_bindings
          else set()
        )
        free_repl_names = {sym.name for sym in free_repl}
        body_free_names = {sym.name for sym in _free_in(body)}
        if var.name in free_repl_names and any(
          k.name in body_free_names for k in inner_bindings
        ):
          forbidden = _free_in(body) | free_repl | set(inner_bindings.keys()) | {var}
          fresh = _fresh_symbol(var, forbidden)
          body = _substitute_with_alpha(body, {var: fresh})
          var = fresh
        new_limits.append((var,))
    new_body = _substitute_with_alpha(body, inner_bindings)
    return s.Integral(new_body, *new_limits)
  if isinstance(expr, s.Limit):
    body, var, point, direction = expr.args
    new_point = _substitute_with_alpha(point, bindings)
    inner_bindings = {k: v for k, v in bindings.items() if k.name != var.name}
    free_repl = (
      set().union(*(_free_in(v) for v in inner_bindings.values())) if inner_bindings else set()
    )
    free_repl_names = {sym.name for sym in free_repl}
    body_free_names = {sym.name for sym in _free_in(body)}
    if var.name in free_repl_names and any(k.name in body_free_names for k in inner_bindings):
      forbidden = _free_in(body) | free_repl | set(inner_bindings.keys()) | {var}
      fresh = _fresh_symbol(var, forbidden)
      body = _substitute_with_alpha(body, {var: fresh})
      var = fresh
    return s.Limit(_substitute_with_alpha(body, inner_bindings), var, new_point, dir=direction)
  if isinstance(expr, s.Derivative):
    # If substituting a differentiation variable with a non-symbol expression, wrap in Subs.
    sub_vars = [
      var
      for var, _ in expr.variable_count
      if var in bindings and not isinstance(bindings[var], s.Symbol)
    ]
    if sub_vars:
      other = {k: v for k, v in bindings.items() if k not in sub_vars}
      base = _substitute_with_alpha(expr, other) if other else expr
      return s.Subs(base, tuple(sub_vars), tuple(bindings[k] for k in sub_vars))
    new_vc = [(bindings.get(var, var), count) for var, count in expr.variable_count]
    new_body = _substitute_with_alpha(expr.expr, bindings)
    return s.Derivative(new_body, *new_vc, evaluate=False)
  if isinstance(expr, s.Subs):
    body = expr.expr
    new_point = tuple(_substitute_with_alpha(p, bindings) for p in expr.point)
    inner_bindings = {k: v for k, v in bindings.items() if k not in expr.variables}
    return s.Subs(_substitute_with_alpha(body, inner_bindings), expr.variables, new_point)
  if isinstance(expr, s.Indexed):
    new_base = _substitute_with_alpha(expr.base, bindings)
    new_indices = tuple(_substitute_with_alpha(idx, bindings) for idx in expr.indices)
    return s.Indexed(new_base, *new_indices)
  if not expr.args:
    return expr
  new_args = tuple(_substitute_with_alpha(arg, bindings) for arg in expr.args)
  if new_args == expr.args:
    return expr
  if isinstance(expr, Held):
    return Held(*new_args)
  return expr.func(*new_args)


def capture_free_subs(expr, bindings):
  return _substitute_with_alpha(expr, bindings) if bindings else expr


def substitute(expr, bindings):
  if not bindings:
    return expr
  if has_inert(expr):
    return capture_free_subs(expr, bindings)
  return expr.xreplace(bindings)


def invalid(expr):
  if isinstance(expr, s.Basic) and expr.has(s.Sum, s.Product, s.Integral, s.Limit):
    # Infinite bounds inside inert sums/integrals/limits are valid symbolic syntax.
    if expr.has(s.zoo, s.nan, s.I):
      return True
    stripped = expr.xreplace(
      {node: s.S.Zero for node in expr.atoms(s.Sum, s.Product, s.Integral, s.Limit)}
    )
    return stripped.has(s.oo, -s.oo)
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
