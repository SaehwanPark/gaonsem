"""Certified real extrema on finite unions of intervals and points."""

import sympy as s

from .core import Unsupported, inline, latex, result, row, values


def decision(title, status, proof, answer="", choices=(), guards=()):
  return result(title, [row(answer, title, guards, choices, status)], proof, "optimization")


def undecided(proof):
  return decision("전역성 미판정", "undecided", proof)


def infeasible(proof):
  return decision("실행 가능 해 없음", "infeasible", proof, r"\varnothing")


def unbounded(minimum, proof):
  return decision(
    "아래로 무한" if minimum else "위로 무한",
    "unbounded",
    proof,
    r"-\infty" if minimum else r"+\infty",
  )


def unattained(minimum, bound, proof):
  return decision(
    ("하한" if minimum else "상한")
    + " · 미도달 · "
    + ("최소점" if minimum else "최대점")
    + " 없음",
    "limit",
    proof,
    latex(bound),
  )


def optimal(minimum, unique, location, value, proof, choices=(), guards=()):
  title = ("유일한 " if unique else "여러 ") + "전역 " + ("최소점" if minimum else "최대점")
  return decision(
    title, "optimal", proof, location + r",\qquad f^{*}=" + latex(value), choices, guards
  )


def domain_of(f, x, tests):
  domain = s.S.Reals
  for test in tests:
    if test is s.false:
      return s.EmptySet
    if test is s.true:
      continue
    if test.free_symbols - {x}:
      raise Unsupported("제약에 남은 매개변수 값을 지정하세요.")
    if isinstance(test, s.Contains) and test.args[0] == x:
      part = test.args[1]
    else:
      part = test.as_set()
    domain = domain.intersect(part)
    if domain is s.EmptySet:
      return domain
  return s.calculus.util.continuous_domain(f, x, domain)


def extrema(f, x, tests, minimum):
  proof = []
  try:
    domain = domain_of(f, x, tests)
    proof.append("실행 가능 범위 " + inline(domain))
    if domain is s.EmptySet:
      return infeasible(proof)
    if f.free_symbols - {x}:
      return undecided(proof + ["기호표에서 매개변수의 값을 지정하세요."])
    portions = domain.args if isinstance(domain, s.Union) else [domain]
    # A pair consists of a bound and the subset that attains it. Open ends contribute only bounds.
    candidates = []
    derivative = s.diff(f, x)
    for part in portions:
      if isinstance(part, s.FiniteSet):
        candidates.extend((f.subs(x, t), s.FiniteSet(t)) for t in part)
        continue
      if not isinstance(part, s.Interval):
        return undecided(proof + ["연결 구간을 유한하게 나누지 못했습니다."])
      for end, opened, side in [
        (part.start, part.left_open, "+"),
        (part.end, part.right_open, "-"),
      ]:
        v = s.limit(f, x, end, dir=side) if opened else f.subs(x, end)
        proof.append(
          ("열린 끝의 극한 " if opened else "포함한 경계값 ") + inline(end) + " → " + inline(v)
        )
        candidates.append((v, s.EmptySet if opened else s.FiniteSet(end)))
      interior = part.interior
      if derivative == 0:
        candidates.append((f, part))
        continue
      # Break at absolute-value corners before solving the derivative on each smooth piece.
      corners = s.EmptySet
      for term in f.atoms(s.Abs):
        corners = corners.union(s.solveset(term.args[0], x, domain=interior))
      differentiable = s.calculus.util.continuous_domain(
        derivative.replace(s.sign, lambda _: s.S.One), x, interior
      )
      corners = corners.union(interior - differentiable)
      if corners is not s.EmptySet and not isinstance(corners, s.FiniteSet):
        return undecided(proof + ["미분이 불가능한 점을 모두 확인하지 못했습니다."])
      for t in corners:
        candidates.append((f.subs(x, t), s.FiniteSet(t)))
        proof.append("미분 경계 후보 " + inline(t))
      chunks = interior - corners
      for segment in chunks.args if isinstance(chunks, s.Union) else [chunks]:
        if not isinstance(segment, s.Interval):
          continue
        a, b = segment.start, segment.end
        mid = (
          (a + b) / 2
          if a.is_finite and b.is_finite
          else a + 1
          if a.is_finite
          else b - 1
          if b.is_finite
          else s.S.Zero
        )
        slope = derivative.replace(s.sign, lambda arg, point=mid: s.sign(arg.subs(x, point)))
        if slope == 0:
          candidates.append((f.subs(x, mid), segment))
          continue
        stationary = s.solveset(slope, x, domain=segment)
        if stationary is not s.EmptySet and not isinstance(stationary, s.FiniteSet):
          return undecided(proof + ["정상점 집합의 완전성 미확인 · " + inline(stationary)])
        for t in stationary:
          candidates.append((f.subs(x, t), s.FiniteSet(t)))
          left = s.limit(s.sign(slope), x, t, dir="-")
          right = s.limit(s.sign(slope), x, t, dir="+")
          kind = (
            "국소 극값이 아님"
            if left == right and left in (-1, 1)
            else "국소 최소점"
            if (left, right) == (-1, 1)
            else "국소 최대점"
            if (left, right) == (1, -1)
            else "국소 판정 보류"
          )
          proof.append("정상점 " + inline(t) + " · " + kind)
    bound = (s.Min if minimum else s.Max)(*(v for v, _ in candidates))
    if bound in (s.oo, -s.oo):
      return unbounded(minimum, proof)
    if not bound.is_finite or bound.has(s.Min, s.Max):
      return undecided(proof + ["후보값의 순서를 확인하지 못했습니다."])
    locations = s.EmptySet
    for v, points in candidates:
      if points is s.EmptySet:
        continue
      equal = s.simplify(s.Eq(v, bound))
      if equal is s.true:
        locations = locations.union(points)
      elif equal is not s.false:
        return undecided(proof + ["최적값의 도달 여부를 확인하지 못했습니다."])
    if locations is s.EmptySet:
      return unattained(minimum, bound, proof)
    finite = isinstance(locations, s.FiniteSet)
    unique = finite and len(locations) == 1
    choices = values(*[(latex(x), p) for p in locations]) if finite else []
    location = latex(x) + (
      "=" + latex(next(iter(locations))) if unique else r"\in " + latex(locations)
    )
    return optimal(minimum, unique, location, bound, proof, choices)
  except (ValueError, TypeError, NotImplementedError, Unsupported, ArithmeticError) as e:
    return undecided(proof + ["후보와 경계 분석이 완료되지 않았습니다. " + str(e)[:120]])
