"""Local expansions and sums, with explicit endpoints."""

import sympy as s

from .core import MathPrinter, Unsupported, checked, inline, latex, result, row, values
from .limits import endpoint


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
    )
  except (NotImplementedError, ValueError, TypeError):
    return result(
      "전개 미확인",
      [row("", "양쪽에서 정수 차수 전개를 확인할 수 없습니다.", status="unresolved")],
      proof,
    )
