"""Local expansions and sums, with explicit endpoints."""

import math

import mpmath as mp
import sympy as s

from .core import MathPrinter, Unsupported, checked, inline, latex, result, row, values
from .limits import endpoint
from .quadrature import compile_real, real_value


def compare_series(f, poly, x, guards, options, proof):
  if options.get("comparison") != "구간 지정":
    return {}
  lo, hi = (endpoint(options[key]) for key in ("left", "right"))
  if (hi > lo) is not s.true:
    raise Unsupported("비교 구간의 끝을 시작보다 크게 지정하세요.")
  span = s.Interval(lo, hi)
  try:
    if (
      (f.free_symbols | poly.free_symbols) - {x}
      or any(
        test.free_symbols - {x} or span.is_subset(test.as_set()) is not True
        for _, test in guards
      )
      or span.is_subset(s.calculus.util.continuous_domain(f, x, span)) is not True
    ):
      raise Unsupported("정의역 미확인")
    with mp.workdps(24):
      actual, approx = compile_real(f, [x]), compile_real(poly, [x])
      start, stop = real_value(lo), real_value(hi)
      samples = [start + (stop - start) * i / 100 for i in range(101)]
      rows = [[float(v), float(actual([v])), float(approx([v]))] for v in samples]
      if not all(math.isfinite(n) for r in rows for n in r):
        raise Unsupported("유한 범위 밖")
    proof.append(
      "원함수와 다항식을 101개 표본에서 비교합니다. 표본의 차이는 구간 전체의 오차 한계가 아닙니다."
    )
    return {"chart": {"labels": [str(x), "원함수", "다항식"], "rows": rows}}
  except (Unsupported, NotImplementedError, ArithmeticError, TypeError, ValueError):
    proof.append("비교 구간 전체의 실수 정의역이나 표본을 확인하지 못해 그래프를 생략했습니다.")
    return {}


def taylor(f, x, guards, options):
  a = endpoint(options["center"])
  degree = endpoint(options["degree"])
  if not degree.is_Integer or not 0 <= degree <= 30:
    raise Unsupported("최고차수는 0~30의 정수로 입력하세요.")
  check = checked(guards, {x: a})
  if isinstance(check, dict):
    return check
  h = s.Dummy(real=True)
  order = int(degree) + 1
  proof = ["전개점 " + inline(a) + " · 최고차수 " + str(degree)]
  try:
    for _, test in guards:
      if x in test.free_symbols and test.as_set().interior.contains(a) is not s.true:
        raise NotImplementedError
    shifted = f.subs(x, h + a)
    left, right = [shifted.series(h, 0, order, dir=d).removeO().expand() for d in "-+"]
    if not left.is_polynomial(h) or not right.is_polynomial(h):
      raise NotImplementedError
    if s.simplify(left - right) != 0:
      return result(
        "양쪽 전개 불일치",
        [row("", "일반 테일러 전개 불가", status="unresolved")],
        proof + ["좌우에서 같은 차수의 계수가 다릅니다."],
      )
    if s.simplify(right.subs(h, 0) - f.subs(x, a)) != 0:
      raise NotImplementedError
    poly = right.subs(h, x - a)
    exact = s.simplify(f - poly) == 0
    shifted_name = latex(x) if not a else r"\left(" + latex(x - a) + r"\right)"
    answer = MathPrinter(
      {"symbol_names": {h: shifted_name}, "order": "rev-lex", "ln_notation": True}
    ).doprint(right)
    if not exact:
      answer += r"+O\left(" + latex((x - a) ** order) + r"\right)"
      proof.append(
        "나머지는 전개점 근방에서의 차수입니다. 전 구간 오차를 보장하지 않으며 다항식만 근사로 재사용합니다."
      )
    return result(
      "정확한 다항식" if exact else "테일러 근사",
      [row(answer, "전개점 " + str(a), guards, values(("다항식", poly)), truncated=not exact)],
      proof,
      **compare_series(f, poly, x, guards, options, proof),
    )
  except Unsupported:
    raise
  except (NotImplementedError, ValueError, TypeError):
    return result(
      "전개 미확인",
      [row("", "양쪽에서 정수 차수 전개를 확인할 수 없습니다.", status="unresolved")],
      proof,
    )


def power_sum(base, harmonic, guards):
  interior = [*guards, ("branch", base > -1), ("branch", base < 1)]
  closed = -s.log(1 - base) if harmonic else 1 / (1 - base)
  proof = [
    "비율판정으로 절댓값 1 미만에서 절대수렴합니다. 1 초과에서는 일반항이 0으로 가지 않습니다."
  ]
  rows = [row(latex(closed), "열린 구간에서 절대수렴", interior, values(("", closed)))]
  for value in [-1, 1]:
    tests = [*guards, ("branch", s.Eq(base, value))]
    if harmonic and value == -1:
      v = -s.log(2)
      rows.append(row(latex(v), "교대급수 · 조건수렴", tests, values(("", v))))
    else:
      rows.append(
        row(
          "",
          "조화급수 발산" if harmonic else "일반항이 0으로 가지 않아 발산",
          tests,
          status="limit",
        )
      )
  proof.append("수렴구간 " + ("[-1, 1)" if harmonic else "(-1, 1)"))
  return result("멱급수" if harmonic else "등비급수", rows, proof)


def summation(f, k, guards, options):
  from .core import Reader

  a = endpoint(options["start"])
  reader = Reader()
  b = s.oo if options["stop"] == "inf" else reader.read(options["stop"])
  if (
    not a.is_Integer
    or k.name in {v.name for v in b.free_symbols}
    or not (b == s.oo or b.is_Integer or b.is_Symbol)
  ):
    raise Unsupported("시작은 정수, 끝은 독립적인 정수 기호나 정수, ∞로 입력하세요.")
  fixed = [g for g in guards if k not in g[1].free_symbols]
  if b.is_Symbol:
    fixed.extend([("branch", s.Contains(b, s.Integers)), ("branch", b >= a)])
  elif b < a:
    raise Unsupported("끝 정수는 시작 이상이어야 합니다.")
  proof = ["인덱스 " + inline(k) + " · " + inline(a) + "부터 " + inline(b) + "까지"]
  problem = s.Sum(f, (k, a, b))
  try:
    for _, test in guards:
      if (
        k in test.free_symbols
        and s.Range(a, b + 1 if b.is_Integer else s.oo).is_subset(test.as_set()) is not True
      ):
        raise NotImplementedError
    if b == s.oo:
      for base in f.free_symbols - {k}:
        if f == base**k and a == 0:
          return power_sum(base, False, fixed)
        if f == base**k / k and a == 1:
          return power_sum(base, True, fixed)
      converges = problem.is_convergent()
      if converges is s.false:
        return result("급수 발산", [row("", "수렴하지 않음", fixed, status="limit")], proof)
      if converges is not s.true:
        raise NotImplementedError
    value = problem.doit()
    if value.has(s.Sum, s.Piecewise, s.zoo, s.oo, s.nan) or value.has(k):
      raise NotImplementedError
    return result(
      "유한합" if b != s.oo else "급수 수렴",
      [row(latex(value), "합", fixed, values(("", value)))],
      proof,
    )
  except (TypeError, ValueError, NotImplementedError):
    return result(
      "합 미확인",
      [row(latex(problem), "정의역 또는 수렴 미확인", fixed, status="unresolved")],
      proof,
    )
