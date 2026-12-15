"""Exact projection for rational LPs and reduced equality-constrained quadratics."""

import sympy as s

from .core import Unsupported, inline, latex, values
from .extrema import decision, infeasible, optimal, unattained, unbounded, undecided


def inequalities(tests):
  constraints = []
  for test in tests:
    d = (test.lhs - test.rhs).expand()
    if test.rel_op in (">=", ">", "=="):
      constraints.append((-d, test.rel_op == ">"))
    if test.rel_op in ("<=", "<", "=="):
      constraints.append((d, test.rel_op == "<"))
  return constraints


def project(constraints, variables):
  """Fourier–Motzkin elimination of u in pairs lower ≤ u ≤ upper."""
  for u in variables:
    upper = []
    lower = []
    remain = set()
    for d, strict in constraints:
      a = d.coeff(u)
      if a == 0:
        remain.add((d, strict))
      else:
        bound = (u - d / a).expand()
        (upper if a > 0 else lower).append((bound, strict))
    if len(upper) * len(lower) > 1500:
      raise Unsupported("투영 분기 한도 초과")
    for l, ls in lower:
      for r, rs in upper:
        remain.add(((l - r).expand(), ls or rs))
    constraints = remain
  return constraints


def interval(cs, variables, t):
  span = s.S.Reals
  for d, strict in project(cs, [x for x in variables if x != t]):
    relation = d < 0 if strict else d <= 0
    if relation is s.false:
      return s.EmptySet
    if relation is not s.true:
      span = span.intersect(relation.as_set())
  return span


def linear_program(f, xs, tests, minimum):
  proof = [
    "유리수 계수의 선형 부등식에 푸리에–모츠킨 소거를 적용했습니다. 엄격한 부등호를 그대로 유지했습니다."
  ]
  z = s.Dummy("z", real=True)
  cs = inequalities(tests + [s.Eq(f, z)])
  allowed = interval(cs, [*xs, z], z)
  proof.append("목적값 범위 " + inline(allowed))
  if allowed is s.EmptySet:
    return infeasible(proof)
  bound = allowed.inf if minimum else allowed.sup
  if bound in (-s.oo, s.oo):
    return unbounded(minimum, proof)
  if allowed.contains(bound) is not s.true:
    return unattained(minimum, bound, proof)
  face = [(d.subs(z, bound), strict) for d, strict in cs]
  ranges = [interval(face, xs, x) for x in xs]
  unique = all(isinstance(p, s.FiniteSet) and len(p) == 1 for p in ranges)
  if unique:
    point = [next(iter(p)) for p in ranges]
    loc = latex(s.Tuple(*xs)) + "=" + latex(s.Tuple(*point))
    choices = values(*[(latex(k), v) for k, v in zip(xs, point, strict=True)])
  else:
    loc = (
      r"\left\{"
      + latex(s.Tuple(*xs))
      + r"\mid "
      + r",\;".join([latex(t) for t in tests] + [latex(f) + "=" + latex(bound)])
      + r"\right\}"
    )
    choices = []
    if len(xs) == 2:
      varying = next(i for i, p in enumerate(ranges) if not isinstance(p, s.FiniteSet))
      y = xs[1 - varying]
      if f.coeff(y) != 0:
        x = xs[varying]
        loc = (
          latex(y)
          + "="
          + latex(s.cancel((bound - f.subs(y, 0)) / f.coeff(y)))
          + r",\quad "
          + latex(x)
          + r"\in "
          + latex(ranges[varying])
        )
        proof.append("최적면 전체를 남은 한 좌표의 범위로 표시했습니다.")
  return optimal(minimum, unique, loc, bound, proof, choices)


def quadratic(f, xs, tests, minimum):
  proof = ["등식 제약을 행 소거하여 실행 가능점과 영공간 방향으로 목적식을 줄였습니다."]
  points = (
    s.linsolve([t.lhs - t.rhs for t in tests], xs) if tests else s.FiniteSet(s.Tuple(*xs))
  )
  if points is s.EmptySet:
    return infeasible(proof)
  base = next(iter(points))
  free = [x for x in xs if x in base.free_symbols]
  reduced = s.expand(f.xreplace(dict(zip(xs, base, strict=True))))
  if free:
    proof.append("축소한 목적식 " + inline(reduced))
    objective = reduced if minimum else -reduced
    h = s.hessian(objective, free)
    if h.is_positive_semidefinite is False:
      return unbounded(
        minimum, proof + ["부호를 맞춘 축소 헤시안에 음의 곡률 방향이 있습니다."]
      )
    if h.is_positive_semidefinite is not True:
      return undecided(proof + ["축소 헤시안의 부호 미확인"])
    roots = s.linsolve([s.diff(objective, x) for x in free], free)
    if roots is s.EmptySet:
      return unbounded(minimum, proof + ["영공간 방향의 일차항이 0이 아닙니다."])
    replacement = dict(zip(free, next(iter(roots)), strict=True))
    base = base.xreplace(replacement)
    proof.append("부호를 맞춘 축소 헤시안이 양의 준정부호이므로 정상점 전체가 전역해입니다.")
  point = dict(zip(xs, base, strict=True))
  value = s.simplify(f.xreplace(point))
  if any(s.simplify(t.xreplace(point)) is not s.true for t in tests) or value.free_symbols:
    return undecided(proof + ["원래 제약 또는 목적값 검산 미완료"])
  location = latex(s.Tuple(*xs)) + "=" + latex(base)
  if base.free_symbols:
    location += r",\quad " + ",".join(sorted(map(latex, base.free_symbols))) + r"\in\mathbb R"
  return optimal(
    minimum,
    not base.free_symbols,
    location,
    value,
    proof,
    values(*[(latex(k), v) for k, v in point.items()]),
  )


def multivariate(f, xs, tests, minimum):
  if s.false in tests:
    return infeasible(["항상 거짓인 제약입니다."])
  tests = [t for t in tests if t is not s.true]
  if not all(getattr(t, "rel_op", "") in ("==", ">", "<", ">=", "<=") for t in tests):
    return undecided(["분리된 정의역이나 정수 제약이 남아 있습니다."])
  try:
    polys = [s.Poly(expr, *xs, domain=s.QQ) for expr in [f] + [t.lhs - t.rhs for t in tests]]
    if all(p.total_degree() <= 1 for p in polys):
      return linear_program(f.expand(), xs, tests, minimum)
    if (
      polys[0].total_degree() <= 2
      and all(p.total_degree() <= 1 for p in polys[1:])
      and all(isinstance(t, s.Equality) for t in tests)
    ):
      return quadratic(f, xs, tests, minimum)
    return kkt(f, xs, tests, minimum)
  except (
    Unsupported,
    s.PolynomialError,
    s.polys.polyerrors.CoercionFailed,
    ValueError,
    NotImplementedError,
  ):
    return undecided(
      ["유리수 계수의 다항식인지, 매개변수와 제약을 모두 지정했는지 확인하세요."]
    )


def kkt(f, xs, tests, minimum):
  """A verified KKT point is sufficient only with convexity and affine equalities."""
  from itertools import combinations

  objective = f if minimum else -f
  eq = [t.lhs - t.rhs for t in tests if isinstance(t, s.Equality)]
  inequalities = [
    t.lhs - t.rhs if t.rel_op == "<=" else t.rhs - t.lhs
    for t in tests
    if t.rel_op in ("<=", ">=")
  ]
  if len(eq) + len(inequalities) != len(tests) or len(inequalities) > 6 or len(xs) > 4:
    return undecided(["열린 제약 또는 활성 집합 탐색 한도를 확인하세요."])
  h = s.hessian(objective, xs)
  convex = (
    h.is_positive_semidefinite is True
    and all(s.hessian(g, xs).is_positive_semidefinite is True for g in inequalities)
    and all(s.hessian(g, xs).is_zero_matrix for g in eq)
  )
  proof = [
    "충분조건 · 목적식과 부등식의 볼록성, 등식의 아핀성 " + ("확인" if convex else "미확인")
  ]
  for count in range(len(inequalities) + 1):
    for subset in combinations(inequalities, count):
      active = eq + list(subset)
      multipliers = [s.Dummy(real=True) for _ in active]
      lagrangian = objective + sum(a * b for a, b in zip(multipliers, active, strict=True))
      equations = [s.diff(lagrangian, x) for x in xs] + active
      for candidate in s.solve(equations, [*xs, *multipliers], dict=True):
        if any(
          v not in candidate or candidate[v].is_real is not True or candidate[v].free_symbols
          for v in [*xs, *multipliers]
        ):
          continue
        if any(s.simplify(t.xreplace(candidate)) is not s.true for t in tests):
          continue
        if any(candidate[v].is_nonnegative is not True for v in multipliers[len(eq) :]):
          continue
        if any(s.simplify(g.xreplace(candidate)) != 0 for g in equations):
          continue
        tight = eq + [g for g in inequalities if s.simplify(g.xreplace(candidate)) == 0]
        licq = not tight or s.Matrix(tight).jacobian(xs).xreplace(candidate).rank() == len(
          tight
        )
        point = s.Tuple(*(candidate[x] for x in xs))
        proof.append(
          "KKT 후보 "
          + inline(point)
          + " · 원제약, 정상성, 승수 부호와 상보성 확인 · 활성 제약 기울기의 선형독립성 "
          + ("확인" if licq else "불충족")
        )
        if convex:
          if h.is_positive_definite is True:
            return optimal(
              minimum,
              True,
              latex(s.Tuple(*xs)) + "=" + latex(point),
              f.xreplace(candidate),
              proof,
              values(*[(latex(x), candidate[x]) for x in xs]),
            )
          value = f.xreplace(candidate)
          location = (
            r"\left\{"
            + latex(s.Tuple(*xs))
            + r"\mid "
            + r",\;".join([latex(t) for t in tests] + [latex(f) + "=" + latex(value)])
            + r"\right\}"
          )
          return decision(
            "전역 " + ("최소점" if minimum else "최대점") + " · 유일성 미확인",
            "optimal",
            proof,
            location + r",\quad f^{*}=" + latex(value),
          )
  return undecided(proof + ["충분조건을 만족하는 전역해를 확인하지 못했습니다."])
