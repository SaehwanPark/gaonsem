"""Real antiderivatives and interval-by-interval convergence checks."""

import sympy as s

from .core import Unsupported, inline, latex, result, row, values
from .limits import endpoint
from .quadrature import quadrature


def primitive(f, x, guards):
  params = sorted(f.free_symbols - {x}, key=str)
  occupied = {str(k) for k in f.free_symbols}
  constants = (
    s.Symbol("C_" + str(k))
    for k in range(1, len(occupied) + 4)
    if "C_" + str(k) not in occupied
  )
  proof = [
    "적분상수는 연결 구간마다 독립입니다. 다음 셀에는 적분상수를 0으로 둔 대표 원시함수를 보냅니다."
  ]
  if params:
    proof.append("적분상수는 " + ", ".join(map(inline, params)) + "에 의존할 수 있습니다.")
  try:
    rep = s.integrate(f, x)
  except (ValueError, NotImplementedError):
    rep = s.Integral(f, x)
  if rep.has(s.Integral, s.Piecewise):
    return result(
      "부정적분 미해결",
      [row(latex(rep), "미평가 또는 조건별 적분 · 검산 보류", guards, status="unresolved")],
    )
  branches = [(None, guards)]
  if any(log.args[0] != x and log.args[0].is_positive is not True for log in rep.atoms(s.log)):
    return result(
      "실수 구간 미확인",
      [row(latex(rep), "로그의 가지 검산 보류", guards, status="unresolved")],
    )
  if rep.has(s.log(x)):
    rep = rep.xreplace({s.log(x): s.log(s.Abs(x))})
    branches = [(v, [*guards, ("branch", v * x > 0)]) for v in (-1, 1)]
  rows = []
  for sign, conditions in branches:
    test = s.diff(rep, x) - f
    if sign:
      t = s.Dummy(positive=True)
      test = test.subs(x, sign * t)
    delta = s.simplify(test)
    constant = next(constants)
    term = latex(constant) + ("(" + ",".join(map(latex, params)) + ")" if params else "")
    answer = latex(rep) + "+" + term
    if delta != 0 or rep.has(s.I):
      rows.append(row(answer, "실수 구간 검산 미확인", conditions, status="unresolved"))
      continue
    label = "미분 검산 완료"
    if rep.has(s.erf, s.erfi, s.Si, s.Ci, s.Ei):
      label = "특수함수 · " + label
    rows.append(
      row(answer, label + " · 재사용 시 적분상수 0", conditions, values(("대표 원시함수", rep)))
    )
    proof.append(
      "대표 원시함수 " + inline(rep) + "의 도함수에서 " + inline(f) + "을 빼면 0입니다."
    )
  return result("원시함수", rows, proof)


def pieces(f, x, guards, a, b):
  target = s.Interval(a, b)
  domain = s.calculus.util.continuous_domain(f, x, target)
  for _, condition in guards:
    if x in condition.free_symbols:
      domain = domain.intersect(condition.as_set())
  missing = target - domain
  if missing is not s.EmptySet and not isinstance(missing, s.FiniteSet):
    raise NotImplementedError
  for part in domain.args if isinstance(domain, s.Union) else [domain]:
    if not isinstance(part, s.Interval):
      raise NotImplementedError
    if part.left_open and part.right_open:
      l, r = part.start, part.end
      mid = (
        (l + r) / 2
        if l.is_finite and r.is_finite
        else l + 1
        if l.is_finite
        else r - 1
        if r.is_finite
        else s.S.Zero
      )
      yield s.Interval(l, mid, left_open=True)
      yield s.Interval(mid, r, right_open=True)
    else:
      yield part


def integral_piece(f, x, part):
  a, b = part.start, part.end
  if not (part.left_open or part.right_open):
    return s.integrate(f, (x, a, b))
  # Approach just one open endpoint at a time from inside the domain.
  t = s.Dummy(positive=True)
  lo = a if not part.left_open else a + t if a.is_finite else -1 / t
  hi = b if not part.right_open else b - t if b.is_finite else 1 / t
  return s.limit(s.integrate(f, (x, lo, hi)), t, 0, dir="+")


def unresolved(proof):
  return result(
    "수렴 미확인", [row("", "정의역과 분리 구간을 확인하세요.", status="unresolved")], proof
  )


def definite(f, x, guards, options):
  a, b = map(endpoint, [options["lower"], options["upper"]])
  orientation = 1
  if a > b:
    a, b, orientation = b, a, -1
  proof = ["적분 범위 " + inline(a) + "부터 " + inline(b) + "까지"]
  fixed = [g for g in guards if x not in g[1].free_symbols]
  if a == b:
    if a.is_infinite:
      return unresolved(proof)
    return result("정적분", [row("0", "같은 양 끝", fixed, values(("", s.S.Zero)))], proof)
  try:
    intervals = list(pieces(f, x, guards, a, b))
    total = s.S.Zero
    divergent = False
    for part in intervals:
      if options["method"] == "수치" and not (part.left_open or part.right_open):
        continue
      v = integral_piece(f, x, part)
      proof.append(inline(part) + "에서 " + inline(v))
      if v in (s.oo, -s.oo) or isinstance(v, s.AccumBounds):
        divergent = True
      elif v.has(s.Integral, s.Limit, s.Piecewise) or v.is_real is not True:
        return unresolved(proof)
      else:
        total += v
    title = "정적분 · 수렴"
    if divergent:
      if options["method"] != "코시 주값":
        return result(
          "이상적분 발산", [row("", "분리 구간에서 발산", fixed, status="limit")], proof
        )
      total = s.Integral(f, (x, a, b)).principal_value()
      if total.is_real is not True or total.has(s.Integral, s.Limit):
        return unresolved(proof)
      title = "코시 주값 · 일반 적분 발산"
      proof.append("특이점 양쪽에서 같은 폭을 제외한 극한입니다.")
    if options["method"] == "수치":
      return quadrature(f, x, intervals, options, orientation, proof, fixed)
    value = s.simplify(orientation * total)
    return result(title, [row(latex(value), title, fixed, values(("", value)))], proof)
  except Unsupported:
    raise
  except (ValueError, TypeError, NotImplementedError):
    return unresolved(proof)


def multiple(f, guards, options):
  from .core import Reader

  proof = ["입력한 순서대로 안쪽부터 적분하며 순서를 교환하지 않습니다."]
  reader = Reader()
  done = set()
  for i in range(2 if options["dimension"] == "이중" else 3):
    x, a, b = [reader.read(options[key + str(i)]) for key in ("axis", "lo", "hi")]
    if not x.is_Symbol or x in done or (a.free_symbols | b.free_symbols) & (done | {x}):
      raise Unsupported("각 경계에는 바깥 변수와 매개변수만 사용할 수 있습니다.")
    done.add(x)
    if not f.is_polynomial(x) or any(
      test.free_symbols & done for _, test in guards + reader.guards
    ):
      return unresolved(proof + ["유한 경계에서 적분 변수에 대한 다항식만 검사합니다."])
    f = s.integrate(f, (x, a, b))
    if f.has(s.Integral) or f.free_symbols & done:
      return unresolved(proof)
    proof.append(
      inline(x) + " · " + inline(a) + "부터 " + inline(b) + "까지 적분한 결과 " + inline(f)
    )
  return result(
    "반복 적분",
    [row(latex(f), "입력 순서 유지", guards + reader.guards, values(("", f)))],
    proof,
  )
