"""Keep interval endpoints and rational projections available for reuse."""

import sympy as s

from .core import Unsupported, latex, normalized, result, row, source, values
from .multi import inequalities, interval


def empty():
  return result("해 없음", [row(r"\varnothing", "공집합", status="complete")], kind="solution")


def solve_region(xs, tests, guards):
  tests = [t for t in [*tests, *(g for _, g in guards)] if t is not s.true]
  if s.false in tests:
    return empty()
  try:
    if any(t.free_symbols - set(xs) for t in tests):
      raise NotImplementedError
    if len(xs) == 1:
      x = xs[0]
      allowed = s.S.Reals
      for t in tests:
        allowed = allowed.intersect(t.as_set())
      if allowed is s.EmptySet:
        return empty()
      rows = []
      for part in allowed.args if isinstance(allowed, s.Union) else [allowed]:
        if isinstance(part, s.FiniteSet):
          rows.append(
            row(
              latex(part), "고립점", choices=values(*[("", v) for v in part]), status="complete"
            )
          )
          continue
        if not isinstance(part, s.Interval):
          raise NotImplementedError
        relation = part.as_relational(x)
        bounds = [
          ("branch", normalized(t))
          for t in (relation.args if isinstance(relation, s.And) else [relation])
        ]
        rows.append(row(latex(part), "해 구간", bounds, values(("", x)), status="complete"))
      return result(
        "실수 해집합", rows, ["원식의 제외점과 모든 부등식의 교집합을 구했습니다."], "solution"
      )
    if len(xs) != 2 or any(
      not hasattr(t, "rel_op")
      or t.rel_op == "!="
      or s.Poly(t.lhs - t.rhs, *xs, domain=s.QQ).total_degree() > 1
      for t in tests
    ):
      raise NotImplementedError
    x, y = xs
    cs = inequalities(tests)
    span = interval(cs, xs, x)
    if span is s.EmptySet:
      return empty()
    lower, upper = [], []
    for expr, strict in cs:
      c = expr.coeff(y)
      if c != 0:
        (upper if c > 0 else lower).append(((y - expr / c).expand(), strict))
    region = None
    if (
      len(lower) == len(upper) == 1
      and isinstance(span, s.Interval)
      and span.start.is_finite
      and span.end.is_finite
      and not any(t for _, t in cs)
    ):
      region = {
        "axis0": source(y),
        "axis1": source(x),
        "lo0": source(lower[0][0]),
        "hi0": source(upper[0][0]),
        "lo1": source(span.start),
        "hi1": source(span.end),
      }
    answer = (
      latex(x)
      + r"\in "
      + latex(span)
      + r",\quad "
      + r",\;".join(latex(t) for t in tests if t.has(y))
    )
    if region:
      r = row(
        answer,
        "안쪽부터 " + str(y) + ", " + str(x),
        choices=values(("1", s.S.One)),
        status="complete",
        region=region,
      )
    else:
      r = row(
        answer,
        "선형 영역",
        [("branch", t) for t in tests],
        values(("", s.Matrix(xs))),
        status="complete",
      )
    return result(
      "실수 영역", [r], ["푸리에–모츠킨 소거로 첫 번째 변수의 범위를 구했습니다."], "solution"
    )
  except (
    Unsupported,
    NotImplementedError,
    TypeError,
    ValueError,
    s.PolynomialError,
    s.polys.polyerrors.CoercionFailed,
  ):
    return result(
      "영역 미해결",
      [row("", "구간 또는 유리수 선형 영역으로 확인하지 못했습니다.", status="unresolved")],
      kind="solution",
    )
