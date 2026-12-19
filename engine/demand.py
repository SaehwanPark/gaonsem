"""Strictly increasing separable log utility, including log transforms of products."""

import sympy as s

from .core import inline, latex, result, row, values
from .extrema import undecided


def positive(expr, tests):
  return expr.is_positive is True or any(
    isinstance(t, (s.StrictGreaterThan, s.StrictLessThan))
    and s.simplify(expr - t.gts + t.lts) == 0
    for t in tests
  )


def demand(f, xs, tests):
  if len(xs) < 2 or not (f.has(s.log) or any(term.exp.free_symbols for term in f.atoms(s.Pow))):
    return None
  params = [t for t in tests if not t.free_symbols.intersection(xs)]
  constraints = [t for t in tests if t.free_symbols.intersection(xs)]
  budgets = [t for t in constraints if not any(t in (x > 0, x >= 0) for x in xs)]
  if len(budgets) != 1:
    return None
  if not all(any(t in (x > 0, x >= 0) for t in constraints) for x in xs):
    return None
  budget = budgets[0]
  if isinstance(budget, s.Equality):
    cost = budget.lhs - budget.rhs
  elif isinstance(budget, (s.LessThan, s.GreaterThan)):
    cost = budget.lts - budget.gts
  else:
    return None
  income = -cost.subs(dict.fromkeys(xs, 0))
  prices = [cost.diff(x) for x in xs]
  if isinstance(budget, s.Equality) and positive(-income, params):
    income = -income
    prices = [-p for p in prices]
    cost = -cost
  if any(p.free_symbols.intersection(xs) for p in prices):
    return None
  product = not f.has(s.log)
  weights = [s.cancel(x * f.diff(x) / (f if product else 1)) for x in xs]
  if any(w.free_symbols.intersection(xs) for w in weights):
    return None
  if (
    product and s.simplify(f / s.prod(x**w for x, w in zip(xs, weights, strict=True)) - 1) != 0
  ):
    return None
  if not all(positive(v, params) for v in [income, *prices, *weights]):
    return undecided(
      ["모든 가격, 소득과 가중치가 양수인지 확인하세요. 경계해는 별도 분석이 필요합니다."]
    )
  total = s.simplify(sum(weights))
  point = {
    x: s.factor(w * income / (p * total)) for x, p, w in zip(xs, prices, weights, strict=True)
  }
  utility = f.xreplace(point)
  multiplier = total * (utility if product else 1) / income
  if s.simplify(cost.xreplace(point)) != 0 or any(
    s.simplify(f.diff(x).xreplace(point) - multiplier * p) != 0
    for x, p in zip(xs, prices, strict=True)
  ):
    return undecided(["원래 목적식의 정상성 또는 예산 검산이 끝나지 않았습니다."])
  proof = [
    "라그랑지안 L = U + λ(소득 − 지출) · 양의 한계효용으로 예산이 활성입니다.",
    "양의 영역에서 "
    + ("단조 증가하는 로그를 취한 " if product else "")
    + "목적식이 엄격히 오목하므로 전역 최대점이 유일합니다.",
    "활성 제약 "
    + inline(s.Eq(cost, 0))
    + " · 원래 목적식의 정상성 잔차와 예산 잔차가 모두 0입니다.",
  ]
  answer = (
    latex(s.Tuple(*xs))
    + "="
    + latex(s.Tuple(*point.values()))
    + r",\quad V="
    + latex(utility)
    + r",\quad \lambda="
    + latex(multiplier)
  )
  choices = values(
    *[(latex(x), v) for x, v in point.items()], ("V", utility), (r"\lambda", multiplier)
  )
  return result(
    "유일한 전역 최대점",
    [
      row(
        answer,
        "수요 · 간접효용 · 예산 승수",
        [("assumption", t) for t in params],
        choices,
        status="optimal",
      )
    ],
    proof,
    "optimization",
  )
