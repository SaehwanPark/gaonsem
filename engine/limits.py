"""Directional limits on the original real domain."""

import sympy as s

from .core import Reader, Unsupported, inline, latex, result, row, values


def endpoint(node):
  if node == "inf":
    return s.oo
  if node == "-inf":
    return -s.oo
  reader = Reader()
  point = reader.read(node)
  if (
    point.free_symbols
    or point.is_real is not True
    or any(t is not s.true for _, t in reader.guards)
  ):
    raise Unsupported("끝점에 실수 상수 또는 ±∞를 입력하세요.")
  return point


def accessible(domain, point, side):
  for part in domain.args if isinstance(domain, s.Union) else [domain]:
    if isinstance(part, s.Interval):
      if side == "-" and part.start < point <= part.end:
        return True
      if side == "+" and part.start <= point < part.end:
        return True
    elif not isinstance(part, s.FiniteSet) and part is not s.EmptySet:
      raise NotImplementedError
  return False


def limits(f, x, guards, options):
  p = endpoint(options["point"])
  sides = {"왼쪽": "-", "오른쪽": "+", "양쪽": "-+"}[options["side"]]
  if p in (s.oo, -s.oo):
    sides = "-" if p == s.oo else "+"
  fixed = [g for g in guards if x not in g[1].free_symbols]
  proof = [inline(x) + " → " + inline(p)]
  rows = []
  answers = []
  try:
    domain = s.S.Reals
    for _, t in guards:
      if x in t.free_symbols:
        domain = domain.intersect(t.as_set())
    proof.append("접근 범위 " + inline(domain))
    if p.is_finite:
      proof.append(
        "함수값 " + (inline(f.subs(x, p)) if domain.contains(p) is s.true else "정의되지 않음")
      )
    for side in sides:
      label = "좌극한" if side == "-" else "우극한"
      if not accessible(domain, p, side):
        rows.append(row("", label + " · 접근 불가", fixed, status="inapplicable"))
        continue
      value = s.limit(f, x, p, dir=side)
      if value.has(s.Limit, s.nan, s.zoo) or value.is_extended_real is not True:
        raise NotImplementedError
      if isinstance(value, s.AccumBounds):
        rows.append(row(latex(value), label + " · 진동", fixed, status="limit"))
        continue
      answers.append(value)
      rows.append(
        row(
          latex(value),
          label,
          fixed,
          values(("", value)),
          status="limit" if value.is_infinite else "expression",
        )
      )
  except (ValueError, TypeError, NotImplementedError):
    return result(
      "극한 미해결", rows + [row("", "접근 범위 또는 극한 미확인", status="unresolved")], proof
    )
  if len(answers) != len(sides):
    title = "양쪽 극한 없음" if len(sides) == 2 else "극한 없음"
  elif len(answers) == 2:
    equal = answers[0].equals(answers[1])
    if equal is None:
      return result("좌우 일치 미확인", rows, proof)
    if not equal:
      return result("양쪽 극한 없음", rows, proof)
    proof.append("좌극한과 우극한이 " + inline(answers[0]) + "로 같습니다.")
    rows = [{**rows[0], "label": "양쪽 극한"}]
    title = "양쪽 극한"
  else:
    title = "무한대에서의 극한" if p.is_infinite else rows[0]["label"]
  return result(title, rows, proof)
