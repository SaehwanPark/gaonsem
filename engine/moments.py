"""Verify the probability law before exposing moments for reuse."""

import sympy as s

from .core import Reader, Unsupported, checked, inline, invalid, latex, result, row, symbol
from .distributions import binomial_pmf, exact
from .limits import endpoint


def diagnostic(label, quantity=None, unknown=False):
  return result(
    label,
    [
      row(
        latex(quantity) if quantity is not None else "",
        label,
        status="unresolved" if unknown else "undefined",
      )
    ],
  )


def finite_law(g, x, y, reader, guards, options):
  law = options["law"]
  joint = law == "결합표"
  if law in ("베르누이", "이항"):
    n = s.S.One if law == "베르누이" else endpoint(options["n"])
    if not n.is_Integer or not 0 <= n <= 100:
      raise Unsupported("시행 수는 0~100의 정수로 지정하세요.")
    p = reader.read(options["p"])
    if p.has(x, y) or p.is_Matrix:
      raise Unsupported("성공확률과 확률변수는 구분하세요.")
    reader.guard(s.Ge(p, 0), "assumption")
    reader.guard(s.Le(p, 1), "assumption")
    entries = [(s.Integer(k), s.S.Zero, binomial_pmf(n, k, p)) for k in range(int(n) + 1)]
  else:
    table = reader.read(options["joint" if joint else "distribution"])
    if table.cols != (3 if joint else 2) or table.rows > 200 or table.has(x, y):
      raise Unsupported(
        "확률표는 2열, 결합표는 3열로 200행까지 입력하고 마지막 열에 확률을 넣으세요."
      )
    entries = [(r[0], r[1] if joint else s.S.Zero, r[-1]) for r in table.tolist()]
  if any(w.is_negative for _, _, w in entries):
    return diagnostic("음수 확률")
  total = s.simplify(sum(w for _, _, w in entries))
  if total != 1:
    return diagnostic(
      "정규화 미확인" if total.free_symbols else "확률 합이 1이 아님",
      total,
      bool(total.free_symbols),
    )
  terms = []
  for a, b, w in entries:
    if w.is_zero:
      continue
    if law in ("확률표", "결합표"):
      reader.guard(s.Ge(w, 0), "assumption")
    point = {x: a, y: b}
    tests = checked(guards, point)
    value = g.subs(point)
    if isinstance(tests, dict) or invalid(value):
      # An undefined value is harmless only on an event of probability zero.
      if w.is_zero is None and w.free_symbols:
        reader.guard(s.Eq(w, 0), "assumption")
        continue
      return diagnostic("가능한 관측점에서 함수가 정의되지 않음")
    reader.guards.extend(tests[0])
    terms.append((value, w))
  if not terms:
    return diagnostic("모든 관측점에서 함수가 정의되지 않음")
  checks = checked(reader.guards, {})
  if isinstance(checks, dict):
    return checks
  conditions = checks[0]
  mean = s.factor(sum(v * w for v, w in terms))
  var = s.factor(sum(v**2 * w for v, w in terms) - mean**2)
  answers = [exact("기댓값 E[g]", mean, conditions), exact("분산 Var(g)", var, conditions)]
  if joint:
    ex = sum(a * w for a, _, w in entries)
    ey = sum(b * w for _, b, w in entries)
    cov = s.factor(sum(a * b * w for a, b, w in entries) - ex * ey)
    answers.append(exact("공분산 Cov(X,Y)", cov, conditions))
  return result(
    law + " 모멘트",
    answers,
    ["확률 합 1 · 표시된 조건에서 유한합으로 계산합니다. 영확률 항은 제외합니다."],
  )


def named_law(g, x, reader, guards, options):
  law = options["law"]
  if (
    not g.is_polynomial(x) or g != 0 and s.degree(g, x) > 12 or any(t.has(x) for _, t in guards)
  ):
    raise Unsupported("이 분포의 기댓값은 12차 이하의 다항식으로 지원합니다.")
  a = reader.read(options["rate" if law == "지수" else "mu"])
  b = reader.read(options["sd"]) if law == "정규" else s.S.One
  if a.has(x) or b.has(x):
    raise Unsupported("분포 모수와 확률변수 x를 구분하세요.")
  if law == "정규":
    reader.guard(s.Gt(b, 0), "assumption")
  else:
    reader.guard(s.Gt(a, 0) if law == "지수" else s.Ge(a, 0), "assumption")
  checks = checked(reader.guards + guards, {})
  if isinstance(checks, dict):
    return checks

  def raw(n):
    if law == "지수":
      return s.factorial(n) / a**n
    if law == "포아송":
      return s.bell(n, a)
    return sum(
      s.binomial(n, j) * a ** (n - j) * b**j * s.factorial2(j - 1) for j in range(0, n + 1, 2)
    )

  def average(f):
    return sum(c * raw(n) for (n,), c in s.Poly(f, x).terms())

  mean = average(g)
  variance = s.factor(average(g**2) - mean**2)
  return result(
    law + " 모멘트",
    [exact("기댓값 E[g]", mean, checks[0]), exact("분산 Var(g)", variance, checks[0])],
    [
      "모수 조건에서 정규화된 분포의 다항 모멘트는 모두 유한합니다. 각 차수의 원점을 기준으로 한 모멘트를 합산했습니다."
    ],
  )


def density_law(g, x, reader, guards, options):
  density = reader.read(options["density"])
  a, b = endpoint(options["lo"]), endpoint(options["hi"])
  if a >= b or density.is_Matrix:
    raise Unsupported("실수 밀도와 증가하는 구간을 지정하세요.")
  interval = s.Interval.open(a, b)
  fixed = []
  for origin, condition in reader.guards + guards:
    if not condition.has(x):
      fixed.append((origin, condition))
    elif condition.free_symbols != {x} or not interval.is_subset(condition.as_set()):
      return diagnostic("구간 내부 정의역 미확인", unknown=True)
  if density.free_symbols - {x}:
    return diagnostic("밀도 모수의 부호·정규화 미확인", unknown=True)
  try:
    negative = s.solve_univariate_inequality(density < 0, x, relational=False, domain=interval)
  except NotImplementedError:
    return diagnostic("밀도 부호 미확인", unknown=True)
  if negative is not s.EmptySet:
    return diagnostic("음수 밀도")

  def integrate(f):
    return s.simplify(s.integrate(f * density, (x, a, b)))

  total = integrate(s.S.One)
  if total.has(s.Integral):
    return diagnostic("정규화 미확인", total, True)
  if total != 1:
    return diagnostic("밀도 적분이 1이 아님", total)
  proof = ["구간 " + inline(interval) + "에서 음이 아닌 밀도의 적분은 1입니다."]
  absolute = integrate(s.Abs(g))
  if (
    absolute.has(s.Integral)
    and s.solve_univariate_inequality(g < 0, x, relational=False, domain=interval) is s.EmptySet
  ):
    absolute = integrate(g)
  if invalid(absolute):
    return diagnostic("절대 모멘트 발산", absolute)
  if absolute.has(s.Integral) or absolute.is_finite is not True:
    return diagnostic("절대수렴 미확인", absolute, True)
  proof.append("절대 1차 모멘트 " + inline(absolute))
  mean = integrate(g)
  if invalid(mean) or mean.has(s.Integral):
    return diagnostic("기댓값 미확인", mean, True)
  second = integrate(g**2)
  answers = [exact("기댓값 E[g]", mean, fixed)]
  if invalid(second):
    answers.append(row(latex(second), "2차 모멘트 발산 · 분산 없음", status="undefined"))
  elif second.has(s.Integral) or second.is_finite is not True:
    answers.append(row(latex(second), "분산 미확인", status="unresolved"))
  else:
    answers.append(exact("분산 Var(g)", s.simplify(second - mean**2), fixed))
  return result("밀도 모멘트", answers, proof)


def moments(g, guards, options):
  x, y = symbol("x"), symbol("y")
  if g.is_Matrix or (options["law"] != "결합표" and g.has(y)):
    raise Unsupported("함수 g(x)를 입력하세요. 결합표에서는 y도 사용할 수 있습니다.")
  reader = Reader()
  if options["law"] == "밀도":
    return density_law(g, x, reader, guards, options)
  if options["law"] in ("정규", "지수", "포아송"):
    return named_law(g, x, reader, guards, options)
  return finite_law(g, x, y, reader, guards, options)
