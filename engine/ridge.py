"""Least squares and all-coefficient ridge, with exact residual checks."""

import sympy as s

from .core import Reader, Unsupported, checked, inline, latex, result, row, symbol, values
from .extrema import undecided


def norm_term(node, reader):
  if (
    node["op"] == "^" and node["args"][0]["op"] == "norm" and reader.read(node["args"][1]) == 2
  ):
    return reader.read(node["args"][0]["args"][0])
  return None


def model(node, w, ctx):
  reader = Reader(ctx.table)
  penalty = s.S.Zero
  loss = None
  for part in node["args"] if node["op"] == "+" else [node]:
    term = norm_term(part, reader)
    if term is not None and term != w and loss is None:
      loss = term
    elif term == w:
      penalty = s.S.One
    elif part["op"] == "*":
      l, r = part["args"]
      if norm_term(l, reader) == w:
        penalty = reader.read(r)
      elif norm_term(r, reader) == w:
        penalty = reader.read(l)
      else:
        return None
    else:
      return None
  if loss is None or penalty.has(w) or w.cols != 1:
    return None
  X = loss.diff(w).doit().T
  y = (X * w - loss).expand()
  if X.has(w) or y.has(w) or not X.is_Matrix or X.cols != w.rows:
    return None
  return X, y, penalty


def fit(X, y, w, penalty):
  prediction = (X * w).applyfunc(s.factor)
  residual = (prediction - y).applyfunc(s.factor)
  loss = s.factor(residual.dot(residual))
  cost = s.factor(penalty * w.dot(w))
  return [
    ("예측", prediction),
    ("잔차", residual),
    ("잔차 제곱합", loss),
    ("벌점", cost),
    ("목적값", s.factor(loss + cost)),
  ]


def concrete(X, y, w, p, guards, proof, positive):
  H = X.T * X + p * s.eye(X.cols)
  rhs = X.T * y
  # Solve normal equations directly. Retain one real parameter per null direction.
  point, params = H.gauss_jordan_solve(rhs)
  used = {str(a) for a in p.free_symbols} | {str(w)}
  free = []
  for i in range(len(params) + len(used) + 1):
    name = "t" if not i else "t_" + str(i)
    if name not in used:
      free.append(symbol(name))
    if len(free) >= len(params):
      break
  point = point.xreplace(dict(zip(params, free))).applyfunc(s.factor)
  if any(s.simplify(x) != 0 for x in H * point - rhs):
    raise Unsupported("정상방정식의 잔차를 판정하지 못했습니다.")
  details = fit(X, y, point, p)
  if positive:
    proof.append("벌점이 양수이면 임의의 0이 아닌 방향에서 헤시안의 이차형식이 양수입니다.")
  else:
    proof.append(
      "벌점 0 · 열 순위 " + str(X.rank()) + " / " + str(X.cols) + " · 정상방정식의 잔차 0"
    )
  if params.rows:
    proof.append(
      "자유변수 "
      + ", ".join(inline(a) for a in free)
      + " ∈ ℝ · 영공간을 따라 같은 목적값입니다."
    )
  note = "여러 전역 최소점" if params.rows else "유일한 전역 최소점"
  answer = latex(w) + "=" + latex(point) + r",\qquad f^*=" + latex(details[-1][1])
  return row(
    answer, note, guards, values((latex(w), point)), "optimal", details=values(*details)
  )


def abstract(X, y, w, p, guards, proof, positive):
  gram = X.T * X + p * s.Identity(w.rows)
  eq = latex(gram * w) + "=" + latex(X.T * y)
  value = latex(y.T * y - y.T * X * w)
  label = "유일한 전역 최소점" if positive else "전역 최소점 집합 · 열이 독립일 때만 유일"
  proof.append(
    "양의 벌점은 헤시안의 양의 정부호성을 보장합니다."
    if positive
    else "벌점 0 · 열 순위가 부족하면 영공간 방향 전체가 해입니다."
  )
  return row(eq + r",\quad f^*=" + value, label, guards, status="optimal")


def ridge(node, w, ctx, guards):
  args = model(node, w, ctx)
  if not args:
    return undecided(["열벡터에서 선형 잔차의 제곱 노름과 모든 계수의 제곱 벌점을 지원합니다."])
  X, y, p = args
  if w in ctx.given:
    raise Unsupported("결정변수의 지정값을 비우세요.")
  X, y, p = ctx.at(X), ctx.at(y), ctx.at(p)
  if p.is_Matrix or p.free_symbols and not isinstance(p, s.Symbol):
    return undecided(["벌점은 상수나 실수 기호 한 개로 지정하세요."])
  rows = []
  base = checked(guards, ctx.given)
  if isinstance(base, dict):
    return base
  guards = base[0]
  if any(w in test.free_symbols for _, test in guards):
    return undecided(["결정변수에 별도의 제약이 남아 있습니다."])
  proof = [
    "정상방정식 · " + inline((X.T * X + p * s.Identity(w.rows)) * w) + "=" + inline(X.T * y),
    "모든 계수에 같은 벌점을 적용했습니다. 헤시안은 그람 행렬과 벌점 행렬 합의 두 배입니다.",
  ]
  for test, positive in [(p > 0, True), (s.Eq(p, 0), False), (p < 0, None)]:
    if test is s.false:
      continue
    cond = guards + ([] if test is s.true else [("branch", test)])
    tests = [t for _, t in cond]
    if (
      isinstance(p, s.Symbol)
      and all(t.free_symbols <= {p} for t in tests)
      and s.reduce_inequalities(tests, p) is s.false
    ):
      continue
    if positive is None:
      rows.append(row("", "음수 벌점 · 전역성 미판정", cond, status="undecided"))
      continue
    penalty = p if positive else s.S.Zero
    if (
      isinstance(X, s.MatrixBase)
      and isinstance(y, s.MatrixBase)
      and not (X.free_symbols | y.free_symbols)
    ):
      rows.append(concrete(X, y, w, penalty, cond, proof, positive))
    else:
      rows.append(abstract(X, y, w, penalty, cond, proof, positive))
  if not rows:
    return undecided(["가정과 벌점 조건을 확인하세요."])
  return result("최소제곱 · 릿지", rows, proof, "optimization")
