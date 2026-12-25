"""Bounded quantifier elimination, parametric existence/universality, and conditional KKT analysis."""

import sympy as s

from .core import Unsupported, inline, latex, normalized, result, row, symbol, values
from .solve import check


def _simplify_branch(conds, guards):
  """Check consistency of a conjunction of conditions under existing guards."""
  guard_tests = [t for _, t in guards]
  kept = []
  for c in conds:
    if c is s.true:
      continue
    if c is s.false:
      return None
    status = check(c, guard_tests + [t for _, t in kept])
    if status is s.false:
      return None
    if status is not s.true:
      kept.append(("branch", normalized(status)))
  return kept


def _format_conj(branch):
  if not branch:
    return r"\text{항상 참}"
  return r" \land ".join(latex(t) for _, t in branch)


def _format_disj(branches):
  if not branches:
    return r"\bot"
  if any(not b for b in branches):
    return r"\top"
  if len(branches) == 1:
    return _format_conj(branches[0])
  parts = []
  for b in branches:
    inner = _format_conj(b)
    parts.append(r"\left(" + inner + r"\right)" if len(b) > 1 else inner)
  return r" \lor ".join(parts)


def _quad_branches(a, b, c, rel_op, quantifier, guards):
  """Exact real QE for degree <= 2 univariate polynomial in x with arbitrary parameters."""
  # Degenerate (a = 0) reduces to linear b*x + c <rel> 0.
  disc = s.factor(b * b - 4 * a * c)
  raw = []

  if quantifier == "∃":
    if rel_op == "==":
      raw.append([s.Ne(a, 0), s.Ge(disc, 0)])
      raw.append([s.Eq(a, 0), s.Ne(b, 0)])
      raw.append([s.Eq(a, 0), s.Eq(b, 0), s.Eq(c, 0)])
    elif rel_op == "!=":
      raw.append([s.Ne(a, 0)])
      raw.append([s.Eq(a, 0), s.Ne(b, 0)])
      raw.append([s.Eq(a, 0), s.Eq(b, 0), s.Ne(c, 0)])
    elif rel_op in (">", ">="):
      strict = rel_op == ">"
      # If a > 0, polynomial -> +oo, always exists.
      raw.append([s.Gt(a, 0)])
      # If a < 0, max is -disc/(4a): > 0 iff disc > 0, >= 0 iff disc >= 0.
      raw.append([s.Lt(a, 0), s.Gt(disc, 0) if strict else s.Ge(disc, 0)])
      # If a == 0, linear:
      raw.append([s.Eq(a, 0), s.Ne(b, 0)])
      raw.append([s.Eq(a, 0), s.Eq(b, 0), s.Gt(c, 0) if strict else s.Ge(c, 0)])
    elif rel_op in ("<", "<="):
      return _quad_branches(-a, -b, -c, ">" if rel_op == "<" else ">=", "∃", guards)
  else:  # ∀
    if rel_op == "==":
      raw.append([s.Eq(a, 0), s.Eq(b, 0), s.Eq(c, 0)])
    elif rel_op == "!=":
      raw.append([s.Ne(a, 0), s.Lt(disc, 0)])
      raw.append([s.Eq(a, 0), s.Eq(b, 0), s.Ne(c, 0)])
    elif rel_op in (">", ">="):
      strict = rel_op == ">"
      raw.append([s.Gt(a, 0), s.Lt(disc, 0) if strict else s.Le(disc, 0)])
      raw.append([s.Eq(a, 0), s.Eq(b, 0), s.Gt(c, 0) if strict else s.Ge(c, 0)])
    elif rel_op in ("<", "<="):
      return _quad_branches(-a, -b, -c, ">" if rel_op == "<" else ">=", "∀", guards)

  branches = []
  for conds in raw:
    kept = _simplify_branch(conds, guards)
    if kept is not None:
      branches.append(kept)
  return branches


def _linear_branches(b, c, rel_op, quantifier, guards):
  raw = []
  if quantifier == "∃":
    if rel_op == "==":
      raw.append([s.Ne(b, 0)])
      raw.append([s.Eq(b, 0), s.Eq(c, 0)])
    elif rel_op == "!=":
      raw.append([s.Ne(b, 0)])
      raw.append([s.Eq(b, 0), s.Ne(c, 0)])
    elif rel_op in (">", ">=", "<", "<="):
      raw.append([s.Ne(b, 0)])
      cmp_fn = {">": s.Gt, ">=": s.Ge, "<": s.Lt, "<=": s.Le}[rel_op]
      raw.append([s.Eq(b, 0), cmp_fn(c, 0)])
  else:  # ∀
    if rel_op == "==":
      raw.append([s.Eq(b, 0), s.Eq(c, 0)])
    elif rel_op == "!=":
      raw.append([s.Eq(b, 0), s.Ne(c, 0)])
    elif rel_op in (">", ">=", "<", "<="):
      cmp_fn = {">": s.Gt, ">=": s.Ge, "<": s.Lt, "<=": s.Le}[rel_op]
      raw.append([s.Eq(b, 0), cmp_fn(c, 0)])

  branches = []
  for conds in raw:
    kept = _simplify_branch(conds, guards)
    if kept is not None:
      branches.append(kept)
  return branches


def reduce_condition(tests, xs, guards, opts):
  """Eliminate a single quantified real variable from a degree <= 2 relation."""
  if len(xs) != 1:
    return result(
      "한정사 제거 미해결",
      [
        row(
          "",
          "단일 변수 다항식(2차 이하)의 한정사 제거만 지원합니다.",
          guards,
          status="unresolved",
        )
      ],
      ["다변수 양화사 제거는 지원 범위 밖입니다."],
      "solution",
    )
  if len(tests) != 1 or not hasattr(tests[0], "rel_op"):
    return result(
      "한정사 제거 미해결",
      [
        row(
          "",
          "단일 등식 또는 부등식에 대한 한정사 제거를 지원합니다.",
          guards,
          status="unresolved",
        )
      ],
      ["복합 조건의 한정사 제거는 지원 범위 밖입니다."],
      "solution",
    )

  x = xs[0]
  rel = tests[0]
  quantifier = opts.get("quantifier", "∃")
  diff = s.expand(rel.lhs - rel.rhs)
  if not diff.is_polynomial(x):
    return result(
      "한정사 제거 미해결",
      [
        row(
          "",
          "비다항식 조건의 매개변수 해 존재 조건은 미해결입니다.",
          guards,
          status="unresolved",
        )
      ],
      ["실수 다항식(2차 이하) 클래스만 지원합니다."],
      "solution",
    )

  deg = s.degree(diff, x)
  if deg > 2:
    return result(
      "한정사 제거 미해결",
      [
        row(
          "",
          f"{deg}차 다항식의 완전한 매개변수 조건은 지원 범위 밖입니다.",
          guards,
          status="unresolved",
        )
      ],
      ["2차 이하 다항식에 대한 정확한 판별식·경계 분기를 지원합니다."],
      "solution",
    )

  if deg == 2:
    poly = s.Poly(diff, x)
    a, b, c = poly.all_coeffs()
    branches = _quad_branches(a, b, c, rel.rel_op, quantifier, guards)
  elif deg == 1:
    poly = s.Poly(diff, x)
    b, c = poly.all_coeffs()
    branches = _linear_branches(b, c, rel.rel_op, quantifier, guards)
  else:
    c = diff
    branches = _linear_branches(s.S.Zero, c, rel.rel_op, quantifier, guards)

  quant_tex = r"\exists" if quantifier == "∃" else r"\forall"
  statement = quant_tex + " " + latex(x) + r"\in\mathbb{R}:\; " + latex(rel)
  if not branches:
    return result(
      "항상 거짓",
      [row(r"\bot", statement, guards, status="complete")],
      ["모든 매개변수 범위에서 조건을 만족하지 않습니다."],
      "solution",
    )

  disj = _format_disj(branches)
  proof = [
    "제거한 양화 변수 "
    + inline(x)
    + " · 실수 범위에서 최고차항이 0인 퇴화 분기를 포함해 분석했습니다.",
    "동치 논리식: " + statement + r" ⇔ " + disj,
  ]
  rows = []
  for idx, branch in enumerate(branches):
    if not branch:
      rows.append(row(r"\top", "모든 매개변수에서 성립", guards, status="complete"))
    else:
      cond_vals = [("", t.lhs - t.rhs) for _, t in branch if hasattr(t, "lhs")]
      rows.append(
        row(
          _format_conj(branch),
          f"조건 분기 {idx + 1}",
          [*guards, *branch],
          values(*cond_vals) if len(cond_vals) == 1 else [],
          status="complete",
        )
      )
  return result(
    "매개변수 조건 도출",
    rows,
    proof,
    "solution",
  )


def kkt_conditions(obj, variables, constraints, guards):
  """Construct symbolic KKT necessary conditions without falsely claiming global optimality."""
  if obj.is_Matrix:
    raise Unsupported("KKT 분석은 스칼라 목적식에 적용하세요.")
  ineqs = []
  eqs = []
  for c in constraints:
    if not hasattr(c, "rel_op"):
      raise Unsupported("제약식은 등식 또는 부등식이어야 합니다.")
    if c.rel_op == "==":
      eqs.append(c.lhs - c.rhs)
    elif c.rel_op == "<=":
      ineqs.append(c.lhs - c.rhs)
    elif c.rel_op == ">=":
      ineqs.append(c.rhs - c.lhs)
    else:
      raise Unsupported("KKT 조건은 닫힌 제약(<=, >=, =)에 적용합니다.")

  lambdas = [symbol(f"lambda_{i + 1}") for i in range(len(ineqs))]
  mus = [symbol(f"mu_{i + 1}") for i in range(len(eqs))]
  lagrangian = (
    obj
    + sum(l * g for l, g in zip(lambdas, ineqs, strict=True))
    + sum(m * h for m, h in zip(mus, eqs, strict=True))
  )
  rows = []
  for x in variables:
    stationarity = s.Eq(s.diff(lagrangian, x), 0)
    rows.append(
      row(
        latex(stationarity),
        "정상성 (" + str(x) + ")",
        guards,
        values(("", stationarity.lhs)),
        status="complete",
      )
    )
  for i, (g, lam) in enumerate(zip(ineqs, lambdas, strict=True)):
    rows.append(
      row(
        latex(s.Le(g, 0))
        + r",\quad "
        + latex(s.Ge(lam, 0))
        + r",\quad "
        + latex(s.Eq(lam * g, 0)),
        f"부등식 제약 {i + 1} · 원시/쌍대 실행가능성·상보여유",
        guards,
        status="complete",
      )
    )
  for i, h in enumerate(eqs):
    rows.append(row(latex(s.Eq(h, 0)), f"등식 제약 {i + 1}", guards, status="complete"))
  proof = [
    "KKT 조건은 제약적격(CQ) 아래에서의 1차 필요조건입니다. KKT를 만족한다는 사실만으로 전역 최적해를 보장하지 않습니다.",
    "활성 제약 집합별(λᵢ > 0 또는 gᵢ = 0)로 분기하고 볼록성·헤시안 조건을 별도로 확인하세요.",
  ]
  return result("KKT 필요조건", rows, proof, "optimization")
