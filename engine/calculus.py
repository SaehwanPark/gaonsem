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
      if d["kind"] == "matrix" and d["symmetric"]:
        self.symmetric[x.T] = x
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
    return expr.doit().xreplace(self.symmetric).doit()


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
  if op == "^" and left["op"] == "norm" and reader.read(parts[1]) == 2:
    inner = left["args"][0]
    return reverse(inner, 2 * g * reader.read(inner), x, reader)
  if len(parts) != 2:
    raise Unsupported("행렬 미분은 전치, 곱, 합과 제곱 노름을 지원합니다.")
  right = parts[1]
  a, b = reader.read(left), reader.read(right)
  if op in ("+", "-"):
    return reverse(left, g, x, reader) + reverse(right, g if op == "+" else -g, x, reader)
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


def derivative(node, x, op, ctx):
  reader = Reader(ctx.table)
  f = reader.read(node)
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
    else:
      answer, title = grad, "그래디언트"
  if not answer.is_Matrix or answer.has(s.Derivative):
    raise Unsupported("기호 미분 결과의 차원을 판정할 수 없습니다.")
  return title, ctx.simplify(answer)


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
  if matrix_vars:
    if len(variables) != 1:
      raise Unsupported("미분할 행렬이나 벡터 한 개를 선택하세요.")
    if op == "diff" and data["order"] > 1:
      if data["order"] != 2:
        raise Unsupported("벡터 미분은 2차까지 지원합니다.")
      op = "hessian"
    title, answer = derivative(node, matrix_vars[0], op, ctx)
  else:
    title, answer = components(reader.read(node), variables, op)
  if answer.has(s.sign, s.DiracDelta, s.Derivative):
    return result(
      "미분 판정 보류", [row(latex(answer), "미분 불능점 미확인", guards, status="unresolved")]
    )
  proof = [
    "열벡터 규약 · 야코비안의 행은 출력, 열은 입력 순서입니다.",
    "곱의 순서를 유지하며 전치와 곱의 미분을 적용했습니다. 행렬 기울기는 df = tr(Gᵀ dX)의 G입니다.",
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
  rows = [
    row(
      latex(answer),
      title + " · " + str(answer.rows) + " × " + str(answer.cols) + symmetry,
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
