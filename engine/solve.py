"""Real solving with explicit zero pivots, independent root and coverage checks."""

import sympy as s
from sympy.solvers.solveset import NonlinearError

from .core import inline, invalid, latex, normalized, result, row, substitute, symbol, values


def simplify_with(expr, tests):
  # Only eliminate a symbol with a provably nonzero linear coefficient.
  for test in tests:
    if not isinstance(test, s.Equality):
      continue
    d = test.lhs - test.rhs
    # A repeated quadratic root has residual -D/(4a). The original domain
    # is checked separately, so a constant multiple of D in the numerator vanishes.
    if isinstance(expr, s.Expr) and expr != 0 and d != 0:
      ratio = s.cancel(s.together(expr).as_numer_denom()[0] / d)
      if ratio.is_finite is True and not ratio.free_symbols:
        return s.S.Zero
    for v in sorted(d.free_symbols, key=str):
      if d.is_polynomial(v) and s.degree(d, v) == 1 and d.expand().coeff(v).is_zero is False:
        expr = expr.subs(v, -d.subs(v, 0) / d.expand().coeff(v))
        break
  return s.simplify(expr)


def check(test, tests):
  test = normalized(simplify_with(test, tests))
  if test in tests:
    return s.true
  if ~test in tests:
    return s.false
  if isinstance(test, (s.Equality, s.Unequality)):
    diff = s.factor(test.lhs - test.rhs)
    for prior in tests:
      if not isinstance(prior, (s.StrictLessThan, s.StrictGreaterThan, s.Unequality)):
        continue
      d = prior.lhs - prior.rhs
      ratio = s.cancel(diff / d)
      if not ratio.free_symbols and ratio.is_zero is False:
        return s.true if isinstance(test, s.Unequality) else s.false
  return test


def partition(test, guards):
  known = check(test, [t for _, t in guards])
  for yes, t in [(True, known), (False, ~known)]:
    if t is not s.false:
      yield yes, guards + ([] if t is s.true else [("branch", normalized(t))])


class Solver:
  def __init__(self, originals, variables, guards):
    self.originals = originals
    self.variables = variables
    self.params = [g for g in guards if not g[1].free_symbols.intersection(variables)]
    self.restrictions = [g for g in guards if g not in self.params]
    self.rows = []
    self.proof = []
    self.budget = 64
    self.used = set().union(
      *(f.free_symbols for f in originals), *(g.free_symbols for _, g in guards), variables
    )

  def unresolved(self, guards, why):
    self.rows.append(row("", "미해결", guards, status="unresolved"))
    self.proof.append(why)

  def empty(self, guards):
    self.rows.append(row(r"\varnothing", "해 없음", guards, status="complete"))

  def fresh(self, n):
    if n == 0:
      return []
    free = []
    for i in range(len(self.used) + n + 1):
      t = symbol("t" if not i else f"t_{i}")
      if t not in self.used:
        free.append(t)
      if len(free) == n:
        break
    return free

  def answer(self, candidates, guards, free=(), partial=False):
    tests = [t for _, t in guards]
    allowed = []
    extra = []
    for candidate in candidates:
      mapping = dict(zip(self.variables, candidate, strict=True))
      shown = inline(candidate[0] if len(candidate) == 1 else s.Tuple(*candidate))
      pending = []
      try:
        verified = [simplify_with(substitute(f, mapping), tests) for f in self.originals]
        for origin, t in self.restrictions:
          ok = check(substitute(t, mapping), tests)
          if ok is s.false or invalid(ok):
            break
          if ok is not s.true:
            pending.append((origin, ok))
        else:
          if all(v == 0 for v in verified) and not any(invalid(x) for x in candidate):
            allowed.append(candidate)
            extra.append(pending)
            self.proof.append(shown + " 원식 " + str(len(verified)) + "개에 대입 · 차이 0")
            continue
          if any(v.is_zero is None for v in verified):
            partial = True
            self.proof.append(shown + " 검산 미확인")
            continue
      except (TypeError, ValueError):
        partial = True
        continue
      self.proof.append(shown + " 제외 · 원식 또는 정의 조건 불충족")
    if not allowed:
      if partial:
        self.unresolved(guards, "나머지 실수 범위의 해를 확인하지 못했습니다.")
      else:
        self.empty(guards)
      return
    if len(extra) > 1 and any(extra):
      # Conditions may differ for the two roots. Never impose one root's guard on another.
      for cand, conditions in zip(allowed, extra, strict=True):
        self.rows.append(
          row(
            latex(cand[0]),
            "조건부 후보",
            guards + conditions,
            values(("", cand[0])),
            status="partial",
          )
        )
      self.proof.append("근별 적용 조건의 합집합 · 나머지 매개변수 범위 미확인")
      return
    guards = guards + extra[0]
    if extra[0] and not free:
      partial = True
    label = "확인한 해 · 완전성 미확인" if partial else "해"
    if len(self.variables) == 1 and not free:
      roots = [c[0] for c in allowed]
      answer = (
        latex(self.variables[0]) + r"\in " + latex(s.FiniteSet(*roots))
        if len(roots) > 1
        else latex(self.variables[0]) + "=" + latex(roots[0])
      )
      choices = values(*[("", v) for v in roots])
      if partial:
        self.proof.append(
          "미해결 범위 " + inline(s.Complement(s.Reals, s.FiniteSet(*roots), evaluate=False))
        )
    else:
      answer = latex(s.Tuple(*self.variables)) + "=" + latex(s.Tuple(*allowed[0]))
      choices = values(
        *[(latex(x), v) for x, v in zip(self.variables, allowed[0], strict=True)]
      )
      if free:
        answer += r",\quad " + ",".join(map(latex, free)) + r"\in\mathbb R"
        label = "자유변수"
        if len(self.variables) == 1 and not extra[0]:
          answer = r"\mathbb R"
          label = "모든 실수"
          choices = []
    self.rows.append(row(answer, label, guards, choices, "partial" if partial else "complete"))

  def linear(self, matrix, guards, pivots=(), col=0):
    if self.budget <= 0:
      self.unresolved(guards, "분기 탐색 한도에 도달했습니다.")
      return
    self.budget -= 1
    r = len(pivots)
    n = len(self.variables)
    tests = [t for _, t in guards]
    if col < n and r < matrix.rows:
      for i in range(r, matrix.rows):
        pivot = simplify_with(matrix[i, col], tests)
        if pivot == 0:
          continue
        for nonzero, g in partition(s.Ne(pivot, 0), guards):
          m = matrix.copy()
          if not nonzero:
            m[i, col] = 0
            self.linear(m, g, pivots, col)
            continue
          m.row_swap(i, r)
          m[r, :] = m[r, :].applyfunc(lambda v, p=pivot: s.cancel(v / p))
          for j in range(m.rows):
            if j != r:
              m[j, :] = (m[j, :] - m[j, col] * m[r, :]).applyfunc(s.cancel)
          self.proof.append(
            inline(pivot)
            + " ≠ 0인 경우 피벗으로 나누어 "
            + inline(self.variables[col])
            + " 소거"
          )
          self.linear(m, g, (*pivots, col), col + 1)
        return
      self.linear(matrix, guards, pivots, col + 1)
      return
    for i in range(r, matrix.rows):
      rhs = simplify_with(matrix[i, n], tests)
      if rhs == 0:
        continue
      for zero, g in partition(s.Eq(rhs, 0), guards):
        if zero:
          m = matrix.copy()
          m[i, n] = 0
          self.linear(m, g, pivots, col)
        else:
          self.empty(g)
          self.proof.append("모순행 0 = " + inline(rhs) + " · 우변이 0이 아닌 경우")
      return
    free = self.fresh(n - r) if n > r else []
    remaining = iter(free)
    ans = [s.S.Zero if j in pivots else next(remaining) for j in range(n)]
    for i, j in enumerate(pivots):
      ans[j] = s.factor(
        matrix[i, n] - sum(matrix[i, k] * ans[k] for k in range(n) if k not in pivots)
      )
    self.answer([ans], guards, free)

  def quadratic(self, a, b, c):
    self.proof.append(
      "최고차항이 0이면 일차 이하로 환원합니다. 나머지는 판별식으로 두 근, 중근, 실근 없음을 구분합니다."
    )
    for nonzero, g in partition(s.Ne(a, 0), self.params):
      if not nonzero:
        self.linear(s.Matrix([[b, -c]]), g)
        continue
      d = s.factor(b * b - 4 * a * c) if b != 0 else s.cancel(-c / a)
      # With a nonzero leading coefficient, -c/a vanishes exactly when c does.
      for sign, test in [(1, s.Gt(d, 0)), (0, s.Eq(d if b != 0 else c, 0)), (-1, s.Lt(d, 0))]:
        known = check(test, [t for _, t in g])
        if known is s.false:
          continue
        branch = g + ([] if known is s.true else [("branch", known)])
        if sign == 1:
          roots = [
            (-b + direction * s.sqrt(d)) / (2 * a) if b != 0 else direction * s.sqrt(d)
            for direction in (-1, 1)
          ]
          self.answer([[v] for v in roots], branch)
        elif sign == 0:
          self.answer([[-b / (2 * a)]], branch)
        else:
          self.empty(branch)

  def polynomial_system(self, equations):
    xs = self.variables
    try:
      if len(xs) > 4 or any(
        not f.is_polynomial(*xs)
        or f.free_symbols - set(xs)
        or s.Poly(f, *xs).total_degree() > 4
        for f in equations
      ):
        raise NotImplementedError
      basis = s.groebner(equations, *xs, domain=s.QQ)
      self.proof.append("동치인 그뢰브너 기저 " + inline(s.Tuple(*basis)))
      if list(basis) == [1]:
        self.empty(self.params)
        return
      if all(p.total_degree() <= 1 for p in basis.polys):
        a, b = s.linear_eq_to_matrix(list(basis), xs)
        self.linear(a.row_join(b), self.params)
        return
      complete = basis.is_zero_dimensional
      if complete:
        candidates = s.solve_poly_system(list(basis), *xs, strict=True)
        if candidates is None:
          raise NotImplementedError
        self.proof.append("영차원 기저의 모든 대수적 해를 구해 실수 여부를 검사했습니다.")
      else:
        candidates = s.nonlinsolve(list(basis), xs)
        if not isinstance(candidates, s.FiniteSet):
          raise NotImplementedError
        self.proof.append("양의 차원 해족에서 누락된 성분이 있을 수 있습니다.")
      for candidate in candidates:
        if any(not isinstance(v, s.Expr) for v in candidate):
          complete = False
          continue
        if any(v.is_real is False for v in candidate):
          continue
        if any(v.is_real is None for v in candidate):
          complete = False
          continue
        params = [x for x in xs if any(v.has(x) for v in candidate)]
        free = self.fresh(len(params))
        mapping = dict(zip(params, free, strict=True))
        point = [v.xreplace(mapping) for v in candidate]
        self.answer([point], self.params, free, partial=not complete)
        if self.rows[-1]["label"] == "해 없음":
          self.rows.pop()
      if not complete:
        self.unresolved(self.params, "나머지 실수 해족의 완전성 미확인")
      elif not self.rows:
        self.empty(self.params)
    except (
      ValueError,
      TypeError,
      NotImplementedError,
      s.PolynomialError,
      s.polys.polyerrors.CoercionFailed,
      s.polys.polyerrors.UnsolvableFactorError,
    ):
      self.unresolved(
        self.params,
        "유리수 계수, 미지수 4개와 4차 이하의 다항 연립식에서 전체 해를 확인할 수 있는지 검사합니다. 매개변수나 미해결 인수가 남아 있습니다.",
      )

  def run(self):
    reduced = [s.cancel(f).as_numer_denom()[0] for f in self.originals]
    try:
      a, b = s.linear_eq_to_matrix(reduced, self.variables)
    except (ValueError, NonlinearError):
      if len(self.variables) != 1 or len(reduced) != 1:
        self.polynomial_system(reduced)
      else:
        x = self.variables[0]
        f = reduced[0]
        if f.is_polynomial(x) and s.degree(f, x) == 2:
          self.quadratic(*s.Poly(f, x).all_coeffs())
        elif f.is_polynomial(x) and f.free_symbols <= {x}:
          roots = s.solveset(f, x, domain=s.Reals)
          if isinstance(roots, s.FiniteSet) or roots is s.EmptySet:
            self.answer([[v] for v in roots], self.params)
          else:
            self.unresolved(self.params, "실근 전체를 확인하지 못했습니다.")
        elif f.subs(x, 0) == 0:
          self.answer([[s.S.Zero]], self.params, partial=True)
        else:
          self.unresolved(self.params, "다항식 외의 해집합을 확인하지 못했습니다.")
    else:
      self.proof.append(
        "확장행렬의 기본 행 연산으로 동치인 연립식을 만들고 0인 피벗을 별도 검사했습니다."
      )
      self.linear(a.row_join(b), self.params)
    complete = all(r["status"] == "complete" for r in self.rows)
    return result(
      "모든 경우 확인" if complete else "완전성 미확인",
      self.rows,
      list(dict.fromkeys(self.proof)),
      "solution",
    )
