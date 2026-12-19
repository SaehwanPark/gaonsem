"""One observation column with scalar exact and small bounded numerical models."""

import re

import mpmath as mp
import sympy as s

from .approximations import approximate_row
from .core import Reader, Unsupported, inline, invalid, result, row, symbol
from .distributions import exact
from .extrema import domain_of
from .limits import endpoint
from .phase import matrix_input
from .projected import geometry, search
from .quadrature import compile_real, real_value
from .statistics import observations


class LogReader(Reader):
  def read(self, e):
    # A zero observation count contributes zero, including the limiting 0 log 0.
    if e["op"] == "*":
      a, b = e["args"]
      for count, log in ((a, b), (b, a)):
        if log["op"] == "ln" and self.read(count) == 0:
          # The extension includes log argument zero, never negative arguments.
          self.guard(s.Ge(self.read(log["args"][0]), 0))
          return s.S.Zero
    return super().read(e)


def formulas(total, xs, tests, bounds):
  # Differentiating log(p) gives 1/p, which alone would accept negative p.
  guards = [("domain", t) for t in s.ordered(tests)]
  guards.extend(("assumption", t) for t in bounds if t not in tests)
  return [
    exact("로그우도 합", total, guards),
    exact("점수벡터", s.Matrix([total.diff(x) for x in xs]), guards),
  ]


def symbolic(total, x, tests, opts, proof):
  lo, hi = endpoint(opts["lo"]), endpoint(opts["hi"])
  if lo >= hi:
    raise Unsupported("모수 하한은 상한보다 작아야 합니다.")
  opened = opts["edge"] == "제외"
  bounds = [x > lo, x < hi] if opened else [x >= lo, x <= hi]
  answers = formulas(total, [x], tests, bounds)
  domain = domain_of(total, x, tests).intersect(s.Interval(lo, hi, opened, opened))
  if not isinstance(domain, s.Interval):
    raise Unsupported("로그우도가 정의되는 연결된 모수 구간이 필요합니다.")
  proof.append("유효 구간 " + inline(domain) + " · 정상점과 양끝 경계 극한을 비교합니다.")
  slope = s.diff(total, x)
  if slope == 0:
    return result(
      "식별 불가 · 상수 로그우도",
      answers + [row("", "정보행렬 특이 · 표준오차 미제공", status="undefined")],
      proof,
    )
  roots = s.solveset(slope, x, domain=domain.interior)
  if (
    roots is not s.EmptySet
    and not isinstance(roots, s.FiniteSet)
    or slope.has(s.sign, s.DiracDelta)
  ):
    raise Unsupported("정상점 전체를 확인할 수 없습니다. 수치 추정을 선택하세요.")
  candidates = [(total.subs(x, z), z, False) for z in roots]
  for end, side, absent in [
    (domain.start, "+", domain.left_open),
    (domain.end, "-", domain.right_open),
  ]:
    value = s.limit(total, x, end, dir=side) if absent else total.subs(x, end)
    proof.append(inline(end) + "에서 " + inline(value))
    candidates.append((value, end, absent))
  bound = s.Max(*(v for v, _, _ in candidates))
  if bound.has(s.Max, s.nan, s.zoo):
    raise Unsupported("후보값의 순서를 결정하지 못했습니다.")
  best = [z for value, z, absent in candidates if not absent and s.simplify(value - bound) == 0]
  if not best:
    return result(
      "로그우도 상한 · 미도달",
      answers + [row(s.latex(bound), "최대우도 추정치 없음", status="limit")],
      proof,
    )
  if len(best) > 1:
    return result("복수 최대우도 추정치", answers + [exact("후보", z) for z in best], proof)
  z = best[0]
  boundary = z in (domain.start, domain.end)
  info = -s.diff(total, x, 2).subs(x, z)
  score = slope.subs(x, z)
  answers.append(exact("추정치 " + x.name, z))
  answers.append(
    row("", "추정점의 점수 미정의", status="undefined")
    if invalid(score)
    else exact("추정점의 점수", score)
  )
  if not invalid(info):
    answers.append(exact("관측정보", info))
  if boundary or info.is_positive is not True or invalid(info):
    answers.append(
      row("", "경계 또는 정보행렬 양의 정부호 미확인 · 표준오차 미제공", status="undefined")
    )
  else:
    answers.extend([exact("관측정보 역수", 1 / info), exact("표준오차", 1 / s.sqrt(info))])
  return result("최대우도 · " + ("경계해" if boundary else "내부해"), answers, proof)


def numerical(total, xs, tests, opts, proof):
  n = len(xs)
  bounds = matrix_input(opts["box"], n, 2)
  reader = Reader()
  seed = reader.read(opts["initial"])
  if not seed.is_Matrix:
    seed = s.Matrix([seed])
  if seed.shape != (n, 1) or seed.free_symbols or reader.guards:
    raise Unsupported("모수별 초기값을 한 열에 입력하세요.")
  opened = opts["edge"] == "제외"
  constraints = []
  for i, x in enumerate(xs):
    a, b = bounds.row(i)
    if a >= b or not a <= seed[i] <= b:
      raise Unsupported("각 모수의 범위와 초기값을 확인하세요.")
    constraints.extend([x > a, x < b] if opened else [x >= a, x <= b])
  answers = formulas(total, xs, tests, constraints)
  constraints.extend(t for t in s.ordered(tests) if t not in constraints)
  proof.extend(
    [
      "초기값 " + inline(seed) + " · 투영 기울기 허용오차 10⁻¹⁰, 최대 500회",
      "정상 후보를 제시합니다. 전역 최대 및 유일성은 미확인입니다.",
    ]
  )
  with mp.workdps(50):
    grad = [compile_real(total.diff(x), xs) for x in xs]
    z, reason = search(
      compile_real(-total, xs),
      [lambda t, f=g: -f(t) for g in grad],
      mp.matrix([real_value(v) for v in seed]),
      geometry(constraints, xs),
      mp.mpf("1e-10"),
      500,
    )
    proof.append(reason)
    if z is None:
      return result("수치 추정 미수렴", answers + [row("", reason, status="unresolved")], proof)
    info = mp.matrix([[-compile_real(total.diff(x, y), xs)(z) for y in xs] for x in xs])
    scores = mp.matrix([g(z) for g in grad])
    answers.extend(
      [
        approximate_row("추정 후보", z),
        approximate_row("추정점의 점수", scores),
        approximate_row("관측정보", info),
      ]
    )
    boundary = any(
      abs(compile_real(t.lhs - t.rhs, xs)(z)) <= mp.mpf("1e-9") for t in constraints
    )
    spectrum = mp.eigsy(info, eigvals_only=True)
    if boundary or min(spectrum) <= mp.mpf("1e-20") * max(1, max(spectrum)):
      answers.append(
        row("", "경계 또는 관측정보 양의 정부호 미확인 · 표준오차 미제공", status="undefined")
      )
    else:
      covariance = mp.inverse(info)
      errors = mp.matrix([mp.sqrt(covariance[i, i]) for i in range(n)])
      answers.extend(
        [approximate_row("관측정보 역행렬", covariance), approximate_row("표준오차", errors)]
      )
    return result(
      "수치 추정 수렴 · " + ("경계 부근" if boundary else "내부 후보"), answers, proof
    )


def likelihood(f, guards, sample, opts):
  data, columns, proof = observations(f, guards, sample, max_columns=1)
  names = [v.strip() for v in opts["parameters"].split(",")]
  if (
    not 1 <= len(names) <= 4
    or len(set(names)) != len(names)
    or any(not re.fullmatch("[A-Za-z]", v) or v == "x" for v in names)
  ):
    raise Unsupported("x와 다른 모수 문자를 중복 없이 1~4개 입력하세요.")
  xs = list(map(symbol, names))
  total = s.S.Zero
  tests = set()
  for value in data:
    reader = LogReader({"x": value})
    term = reader.read(opts["loglik"])
    if invalid(term) or term.free_symbols - set(xs) or term.is_Matrix:
      raise Unsupported("관측값과 모수에 대한 실수 로그우도를 입력하세요.")
    total += term
    tests.update(t for _, t in reader.guards)
  if s.false in tests:
    raise Unsupported("로그우도 정의역 밖의 관측값이 있습니다.")
  tests = {
    s.simplify(t)
    for t in tests
    if not (isinstance(t, s.GreaterThan) and s.Gt(t.lhs, t.rhs) in tests)
  }
  tests.discard(s.true)
  proof.extend(
    [
      "관측 열 " + columns[0] + " · 모수 순서 " + ", ".join(names),
      "독립 관측의 로그우도를 합합니다. 로그 항의 계수가 0이면 진수가 0인 점까지 값 0으로 연장합니다. 음수인 진수는 제외합니다. 관측정보는 헤시안의 음수입니다.",
    ]
  )
  if opts["method"] == "수치":
    return numerical(total, xs, tests, opts, proof)
  if len(xs) > 1:
    raise Unsupported("여러 모수는 수치 추정을 선택하세요.")
  return symbolic(total, xs[0], tests, opts, proof)
