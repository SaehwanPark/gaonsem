"""Projected gradient on small affine feasible sets; no global claim."""

from itertools import combinations

import mpmath as mp
import sympy as s

from .approximations import approximate_row
from .core import Reader, Unsupported, result, row
from .limits import endpoint
from .quadrature import compile_real, real_value


def geometry(tests, xs):
  eq, ineq, strict = [], [], []
  for t in tests:
    if t is s.true:
      continue
    if isinstance(t, s.Equality):
      g = t.lhs - t.rhs
      group = eq
    elif isinstance(t, (s.LessThan, s.GreaterThan, s.StrictLessThan, s.StrictGreaterThan)):
      g = t.lts - t.gts
      group = ineq
      if t.rel_op in ("<", ">"):
        strict.append(compile_real(g, xs))
    else:
      raise Unsupported("수치 최적화는 선형 등식과 부등식을 지원합니다.")
    if (
      not g.is_polynomial(*xs) or s.Poly(g, *xs).total_degree() > 1 or g.free_symbols - set(xs)
    ):
      raise Unsupported("선형 제약과 수치 계수를 입력하세요.")
    group.append(
      ([real_value(g.diff(x)) for x in xs], real_value(-g.subs(dict.fromkeys(xs, 0))))
    )
  if len(ineq) > 8 or len(xs) > 4:
    raise Unsupported("변수 4개와 부등식 8개까지 지원합니다.")
  # Closest feasible point lies on an affine face. Enumerate independent active sets.
  maps = []
  for k in range(min(len(ineq), len(xs)) + 1):
    for active in combinations(ineq, k):
      constraints = eq + list(active)
      if not constraints:
        maps.append((mp.eye(len(xs)), mp.zeros(len(xs), 1)))
        continue
      if len(constraints) > len(xs):
        continue
      mat = mp.matrix([a for a, _ in constraints])
      try:
        projection = mat.T * mp.inverse(mat * mat.T)
      except ZeroDivisionError:
        continue
      maps.append(
        (
          mp.eye(len(xs)) - projection * mat,
          projection * mp.matrix([b for _, b in constraints]),
        )
      )

  def violation(z):
    return max(
      [mp.mpf(0)]
      + [abs(mp.fdot(a, z) - b) for a, b in eq]
      + [mp.fdot(a, z) - b for a, b in ineq]
    )

  def project(z):
    candidates = (m * z + c for m, c in maps)
    return min(
      (v for v in candidates if violation(v) < mp.mpf("1e-28")),
      key=lambda v: mp.norm(v - z),
      default=None,
    )

  return project, violation, lambda z: all(g(z) < 0 for g in strict)


def search(f, grad, z, geometry, tol, steps):
  project, violation, inside = geometry
  if not inside(z):
    return None, "시작점이 열린 제약 또는 정의역 밖입니다."
  z = project(z)
  if z is None or not inside(z):
    return None, "시작점을 제약 영역에 투영하지 못했습니다."
  scale = mp.mpf(1)
  for step in range(steps + 1):
    g = mp.matrix([fn(z) for fn in grad])
    projected = project(z - g)
    if projected is None:
      return None, "제약 투영 실패"
    residual = mp.norm(projected - z)
    if residual <= tol and violation(z) <= tol:
      return (
        z,
        f"{step}회 · 투영 기울기 {mp.nstr(residual, 5)} · 제약 위반량 {mp.nstr(violation(z), 5)}",
      )
    if step == steps:
      break
    for _ in range(45):
      trial = project(z - scale * g)
      if (
        trial is not None
        and inside(trial)
        and f(trial) <= f(z) + mp.mpf("0.0001") * mp.fdot(g, trial - z)
      ):
        z = trial
        scale = min(2 * scale, mp.mpf(1000))
        break
      scale /= 2
    else:
      return None, "감소하는 실행 가능 방향 미확인"
  return None, f"반복 한도 {steps}회 도달"


def numerical_optimum(f, xs, tests, minimum, opts):
  reader = Reader()
  seeds = reader.read(opts["starts"])
  if not seeds.is_Matrix:
    seeds = s.Matrix([seeds])
  if reader.guards or seeds.free_symbols or seeds.rows != len(xs) or seeds.cols > 10:
    raise Unsupported("변수 순서대로 시작점을 열마다 하나씩 최대 10개 입력하세요.")
  steps = endpoint(opts["maxsteps"])
  tolerance = endpoint(opts["precision"])
  if (
    not steps.is_Integer or not 1 <= steps <= 2000 or not s.Rational(1, 10**20) <= tolerance < 1
  ):
    raise Unsupported("최대 반복 1~2000, 허용 오차 10⁻²⁰ 이상 1 미만을 지정하세요.")
  rows = []
  proof = [
    "투영 기울기와 제약 위반량이 허용 오차 이하인 정상 후보입니다. 국소 최적성과 전역성, 유일성은 미확인입니다."
  ]
  with mp.workdps(50):
    geo = geometry(tests, xs)
    target = f if minimum else -f
    objective = compile_real(target, xs)
    grad = [compile_real(target.diff(x), xs) for x in xs]
    for i in range(seeds.cols):
      seed = seeds[:, i]
      label = f"시작점 {i + 1} · "
      try:
        z, msg = search(
          objective,
          grad,
          mp.matrix([real_value(v) for v in seed]),
          geo,
          real_value(tolerance),
          int(steps),
        )
        if z is None:
          rows.append(row("", label + msg, status="unresolved"))
          continue
        rows.append(approximate_row(label + msg, z, digits=25))
        rows.append(
          approximate_row(label + "목적값", objective(z) * (1 if minimum else -1), digits=25)
        )
      except (ArithmeticError, TypeError, ValueError):
        rows.append(row("", label + "미수렴 · 정의역을 확인하세요.", status="unresolved"))
  return result("수치 최적화 · 후보 검사", rows, proof, "optimization")
