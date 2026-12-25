"""Matrix derivatives in the real, column-vector convention."""

import sympy as s

from .core import (
  OddPower,
  Reader,
  Unsupported,
  checked,
  inline,
  latex,
  result,
  row,
  substitute,
  symbol,
  values,
)


def dimension(text):
  return int(text) if text.isdigit() else s.Symbol(text, integer=True, positive=True)


class Context:
  def __init__(self, declarations):
    self.table = {}
    self.symmetric = {}
    self.invertible = set()
    self.pd = set()
    self.psd = set()
    self.full_col_rank = set()
    self.given = {}
    self.guards = []
    for d in declarations:
      key = d["key"]
      x = (
        symbol(key)
        if d["kind"] == "scalar"
        else s.MatrixSymbol(key, dimension(d["rows"]), dimension(d["cols"]))
      )
      self.table[key] = x
      if d["kind"] == "matrix":
        if d.get("symmetric") or d.get("pd") or d.get("psd"):
          self.symmetric[x.T] = x
        if d.get("invertible") or d.get("pd"):
          self.invertible.add(x)
        if d.get("pd"):
          self.pd.add(x)
          self.psd.add(x)
        if d.get("psd"):
          self.psd.add(x)
        if d.get("fullColRank"):
          self.full_col_rank.add(x)
      if d["value"]:
        reader = Reader()
        val = reader.read(d["value"])
        self.guards.extend(reader.guards)
        if val.free_symbols:
          raise Unsupported("기호표의 값은 상수로 지정하세요.")
        if x.is_Matrix and d["symmetric"] and val != val.T:
          raise Unsupported(key + "의 대칭 가정과 입력값이 일치하지 않습니다.")
        self.given[x] = val

  def at(self, expr):
    return substitute(expr, self.given).doit()

  def simplify(self, expr):
    out = expr.doit()
    # Simplify Inverse(M).T -> Inverse(M) for symmetric M.
    for m_t, m in self.symmetric.items():
      out = out.xreplace({m_t: m, s.Inverse(m).T: s.Inverse(m)})
    return out.doit()


def _is_inv_node(node, reader):
  return node["op"] == "inv" or (
    node["op"] == "^"
    and reader.read(node["args"][0]).is_Matrix
    and reader.read(node["args"][1]) == -1
  )


def _matrix_guard_notes(node, reader, ctx, notes):
  """Record required invertibility / positive-definiteness conditions."""
  op = node["op"]
  if op == "logdet":
    a = reader.read(node["args"][0])
    if a in ctx.pd:
      notes.append(inline(a) + " 양의 정부호 가정 적용 · 역행렬 존재 및 logdet 정의역 보장")
    else:
      notes.append(inline(a) + " 양의 정부호(실수 대칭) 조건이 필요합니다.")
  elif _is_inv_node(node, reader):
    a = reader.read(node["args"][0])
    if a not in ctx.invertible:
      notes.append(inline(a) + " 가역 조건이 필요합니다.")
  for child in node.get("args", []):
    _matrix_guard_notes(child, reader, ctx, notes)


def forward_diff(node, x, dx, reader, ctx):
  """Compute symbolic matrix differential d(expr) in terms of dX."""
  op = node["op"]
  if op == "sym":
    val = reader.read(node)
    if val == x:
      return dx
    return s.ZeroMatrix(*val.shape) if val.is_Matrix else s.S.Zero
  parts = node["args"]
  if not parts or not reader.read(node).has(x):
    val = reader.read(node)
    return s.ZeroMatrix(*val.shape) if val.is_Matrix else s.S.Zero
  if op == "transpose":
    return forward_diff(parts[0], x, dx, reader, ctx).T
  if op == "neg":
    return -forward_diff(parts[0], x, dx, reader, ctx)
  if op == "tr":
    return s.Trace(forward_diff(parts[0], x, dx, reader, ctx))
  if op == "logdet":
    a = reader.read(parts[0])
    da = forward_diff(parts[0], x, dx, reader, ctx)
    return s.Trace(s.Inverse(a) * da)
  if op == "det":
    a = reader.read(parts[0])
    da = forward_diff(parts[0], x, dx, reader, ctx)
    return s.Determinant(a) * s.Trace(s.Inverse(a) * da)
  if _is_inv_node(node, reader):
    a = reader.read(parts[0])
    da = forward_diff(parts[0], x, dx, reader, ctx)
    return -s.Inverse(a) * da * s.Inverse(a)
  if op == "ln":
    a = reader.read(parts[0])
    da = forward_diff(parts[0], x, dx, reader, ctx)
    return da / a
  if op == "exp":
    a = reader.read(parts[0])
    da = forward_diff(parts[0], x, dx, reader, ctx)
    return s.exp(a) * da
  if op == "^" and parts[0]["op"] == "norm" and reader.read(parts[1]) == 2:
    inner = reader.read(parts[0]["args"][0])
    d_inner = forward_diff(parts[0]["args"][0], x, dx, reader, ctx)
    return 2 * s.Trace(inner.T * d_inner)
  if len(parts) == 2:
    left, right = parts
    a, b = reader.read(left), reader.read(right)
    da = forward_diff(left, x, dx, reader, ctx)
    db = forward_diff(right, x, dx, reader, ctx)
    if op == "+":
      return da + db
    if op == "-":
      return da - db
    if op == "*":
      return da * b + a * db
    if op == "hadamard":
      return s.HadamardProduct(da, b) + s.HadamardProduct(a, db)
    if op == "/" and not b.has(x):
      return da / b
  raise Unsupported("이 식의 기호 전미분은 지원 범위 밖입니다.")


def reverse(node, g, x, reader):
  """Propagate the coefficient of dX in tr(Gᵀ dX), respecting product order."""
  op = node["op"]
  if op == "sym":
    if reader.read(node) == x:
      return g
    return s.ZeroMatrix(*x.shape)
  parts = node["args"]
  if not parts or not reader.read(node).has(x):
    return s.ZeroMatrix(*x.shape)
  left = parts[0]
  if op == "transpose":
    return reverse(left, g.T, x, reader)
  if op == "neg":
    return reverse(left, -g, x, reader)
  if op == "tr":
    m = reader.read(left)
    return reverse(left, g * s.Identity(m.rows), x, reader)
  if op == "logdet":
    m = reader.read(left)
    return reverse(left, g * s.Inverse(m).T, x, reader)
  if op == "det":
    m = reader.read(left)
    return reverse(left, g * s.Determinant(m) * s.Inverse(m).T, x, reader)
  if _is_inv_node(node, reader):
    m = reader.read(left)
    inv_t = s.Inverse(m).T
    return reverse(left, -inv_t * g * inv_t, x, reader)
  if op == "ln":
    u = reader.read(left)
    return reverse(left, g / u, x, reader)
  if op == "exp":
    u = reader.read(left)
    return reverse(left, g * s.exp(u), x, reader)
  if op == "^" and left["op"] == "norm" and reader.read(parts[1]) == 2:
    inner = left["args"][0]
    return reverse(inner, 2 * g * reader.read(inner), x, reader)
  if len(parts) != 2:
    raise Unsupported(
      "행렬 미분은 전치, 곱, 합, trace, det, logdet, 역행렬, 성분별 곱과 제곱 노름을 지원합니다."
    )
  right = parts[1]
  a, b = reader.read(left), reader.read(right)
  if op in ("+", "-"):
    return reverse(left, g, x, reader) + reverse(right, g if op == "+" else -g, x, reader)
  if op == "hadamard":
    return reverse(left, s.HadamardProduct(g, b), x, reader) + reverse(
      right, s.HadamardProduct(g, a), x, reader
    )
  if op == "/" and not b.has(x):
    return reverse(left, g / b, x, reader)
  if op == "*":
    if not a.is_Matrix and not a.has(x):
      return reverse(right, g * a, x, reader)
    if not b.is_Matrix and not b.has(x):
      return reverse(left, g * b, x, reader)
    if a.is_Matrix and b.is_Matrix:
      return reverse(left, g * b.T, x, reader) + reverse(right, a.T * g, x, reader)
  raise Unsupported("이 곱의 행렬 미분은 지원 범위 밖입니다.")


def _ols_note(hess, ctx):
  """Detect linear least-squares normal equations and report rank uniqueness condition."""
  if not isinstance(hess, s.MatrixBase) and hess.is_Matrix:
    h = s.expand(hess)
    if (
      isinstance(h, s.MatMul)
      and len(h.args) == 3
      and h.args[0] == 2
      and isinstance(h.args[1], s.Transpose)
      and h.args[1].arg == h.args[2]
    ):
      mat = h.args[2]
      if mat in ctx.full_col_rank:
        return (
          inline(mat)
          + " 열이 full column rank이므로 "
          + inline(mat.T * mat)
          + "이 양의 정부호·가역이며 유일한 최소해는 "
          + inline(s.Inverse(mat.T * mat) * mat.T)
          + "y 형태입니다."
        )
      return (
        inline(mat)
        + "의 열이 full column rank일 때만 "
        + inline(mat.T * mat)
        + "가 가역이며 유일한 최소해가 존재합니다."
      )
  return None


def derivative(node, x, op, ctx):
  reader = Reader(ctx.table)
  f = reader.read(node)
  notes = []
  _matrix_guard_notes(node, reader, ctx, notes)
  if op == "differential":
    dx = s.MatrixSymbol("d" + x.name, *x.shape)
    ans = ctx.simplify(forward_diff(node, x, dx, reader, ctx))
    return "전미분", ans, notes
  if op == "jacobian" or (op == "diff" and f.is_Matrix and f.shape != (1, 1)):
    if not f.is_Matrix or f.cols != 1 or x.cols != 1:
      raise Unsupported("야코비안의 입력과 출력은 열벡터여야 합니다.")
    # SymPy orders a vector derivative by input then output.
    answer = f.diff(x).doit().T if f.has(x) else s.ZeroMatrix(f.rows, x.rows)
    title = "야코비안"
  else:
    if f.is_Matrix and f.shape != (1, 1):
      raise Unsupported("그래디언트는 스칼라 목적식에 사용하세요.")
    grad = ctx.simplify(reverse(node, s.S.One, x, reader))
    if op == "hessian":
      if x.cols != 1:
        raise Unsupported("헤시안은 열벡터 변수에서 지원합니다.")
      answer = grad.diff(x).doit().T if grad.has(x) else s.ZeroMatrix(x.rows, x.rows)
      title = "헤시안"
      ols = _ols_note(answer, ctx)
      if ols:
        notes.append(ols)
    else:
      answer, title = grad, "그래디언트"
  if (not answer.is_Matrix and op != "differential") or answer.has(s.Derivative):
    raise Unsupported("기호 미분 결과의 차원을 판정할 수 없습니다.")
  return title, ctx.simplify(answer), notes


def components(f, variables, op):
  if op == "jacobian":
    if not isinstance(f, s.MatrixBase) or f.cols != 1:
      raise Unsupported("출력 열벡터를 [f;g]처럼 입력하세요.")
    return "야코비안", f.jacobian(variables)
  if f.is_Matrix:
    raise Unsupported("스칼라 목적식을 입력하세요.")
  if op == "hessian":
    return "헤시안", s.hessian(f, variables)
  return "그래디언트", s.ImmutableMatrix([s.diff(f, x) for x in variables])


def derivative_guards(answer, variables, guards, proof):
  """Intersect sufficient domains of every component, including cancelled radicals."""
  bounds = list(guards)
  positive = set()
  for origin, test in guards:
    if origin != "domain" or not test.free_symbols.intersection(variables):
      continue
    if isinstance(test, (s.GreaterThan, s.LessThan)):
      strict = test.strict
      bounds.append(("branch", strict))
      positive.add(strict.gts - strict.lts)
      proof.append(
        "미분 공식의 충분조건만 표시했습니다. 정의역 경계에서의 미분 가능성은 미확인입니다."
      )
  for term in answer.atoms(OddPower):
    base, exponent = term.args
    if exponent.is_negative:
      bounds.append(("branch", s.Ne(base, 0)))
      proof.append("음의 지수가 생긴 미분식에서 밑이 0인 점은 별도 확인이 필요합니다.")
  for entry in answer if isinstance(answer, s.MatrixBase) else [answer]:
    denominator = s.denom(s.together(entry))
    for factor in s.Mul.make_args(denominator):
      base, exponent = factor.as_base_exp()
      if not factor.free_symbols or (base in positive and exponent.is_positive):
        continue
      bound = s.Ne(base if exponent.is_positive else factor, 0)
      if bound is not s.true and ("domain", bound) not in bounds:
        bounds.append(("branch", bound))
        proof.append(
          "각 성분의 분모가 0이 아닌 곳에서 미분식을 사용합니다. 나머지 점은 미확인입니다."
        )
  return bounds


def calculus(data, reader, ctx, guards):
  variables = [ctx.table.get(k, symbol(k)) for k in data["vars"]]
  node = data["es"][0]
  op = data["op"]
  matrix_vars = [x for x in variables if x.is_Matrix]
  matrix_notes = []
  if matrix_vars:
    if len(variables) != 1:
      raise Unsupported("미분할 행렬이나 벡터 한 개를 선택하세요.")
    if op == "diff" and data["order"] > 1:
      if data["order"] != 2:
        raise Unsupported("벡터 미분은 2차까지 지원합니다.")
      op = "hessian"
    title, answer, matrix_notes = derivative(node, matrix_vars[0], op, ctx)
  else:
    title, answer = components(reader.read(node), variables, op)
  if answer.has(s.sign, s.DiracDelta, s.Derivative):
    return result(
      "미분 판정 보류", [row(latex(answer), "미분 불능점 미확인", guards, status="unresolved")]
    )
  proof = [
    "열벡터 규약 · 야코비안의 행은 출력, 열은 입력 순서입니다.",
    "곱의 순서를 유지하며 전치와 곱의 미분을 적용했습니다. 행렬 기울기는 df = tr(Gᵀ dX)의 G입니다.",
    *matrix_notes,
  ]
  if not matrix_vars:
    guards = derivative_guards(answer, variables, guards, proof)
  if ctx.symmetric:
    proof.append(
      "대칭 가정 적용 · "
      + ", ".join(inline(x) + "=" + inline(y) for x, y in ctx.symmetric.items())
    )
  symmetry = (
    " · 대칭 " + ", ".join(str(x) for x in ctx.symmetric.values()) if ctx.symmetric else ""
  )
  dims = str(answer.rows) + " × " + str(answer.cols) if answer.is_Matrix else "스칼라"
  rows = [
    row(
      latex(answer),
      title + " · " + dims + symmetry,
      guards,
      values(("", answer)),
    )
  ]
  if ctx.given:
    tests = checked(guards, ctx.given)
    if isinstance(tests, dict):
      return tests
    numeric = ctx.at(answer)
    rows.append(row(latex(numeric), "지정값 대입", tests[0], values(("", numeric))))
    proof.append(
      "대입한 값 · " + ", ".join(inline(k) + "=" + inline(v) for k, v in ctx.given.items())
    )
  return result(title, rows, proof)
