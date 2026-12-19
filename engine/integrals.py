"""Real antiderivatives and interval-by-interval convergence checks."""

import sympy as s

from .core import inline, latex, result, row, values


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
