"""Real Fourier harmonics and the angular-frequency convention on the real line."""

import re

import mpmath as mp
import sympy as s

from .core import Unsupported, inline, invalid, latex, result, row, symbol, values
from .distributions import exact
from .laplace import axes
from .limits import endpoint
from .quadrature import compile_real, real_value


def pending(message, proof):
  return result(message, [row("", "계수 또는 적분 수렴 미확인", status="unresolved")], proof)


def series(f, t, opts):
  period = endpoint(opts["period"])
  m = endpoint(opts["harmonics"])
  if period <= 0 or not m.is_Integer or not 1 <= m <= 20:
    raise Unsupported("양의 주기와 1~20차 부분합을 지정하세요.")
  n = s.Symbol("n" if t.name != "n" else "k", integer=True, positive=True)
  base = 2 * s.pi / period
  half = period / 2
  proof = [
    "중심 0, 주기 "
    + inline(period)
    + "의 주기적 연장입니다. 기본 각주파수 "
    + inline(base)
    + " rad/시간입니다.",
    "조각별 매끄러운 주기 함수의 점프에서는 양쪽 극한의 평균으로 수렴합니다. 부분합과 원함수는 다를 수 있습니다.",
  ]

  def coefficient(term):
    return s.simplify(s.integrate(f * term, (t, -half, half)) / half)

  a0 = coefficient(1)
  a = coefficient(s.cos(n * base * t))
  b = coefficient(s.sin(n * base * t))
  if any(invalid(c) or c.has(s.Integral) for c in [a0, a, b]):
    return pending("푸리에 급수 미확인", proof)
  partial = a0 / 2
  for k in range(1, int(m) + 1):
    ak, bk = a.subs(n, k), b.subs(n, k)
    if invalid(ak) or invalid(bk):
      ak, bk = coefficient(s.cos(k * base * t)), coefficient(s.sin(k * base * t))
    partial += ak * s.cos(k * base * t) + bk * s.sin(k * base * t)
  rows = [
    exact("상수항 a₀/2", a0 / 2),
    row(latex(a), "코사인 계수 · " + str(n) + " ≥ 1"),
    row(latex(b), "사인 계수 · " + str(n) + " ≥ 1"),
    row(latex(partial), str(m) + "차 부분합", choices=values(("", partial)), truncated=True),
  ]
  start = s.limit(f, t, -half, dir="+")
  end = s.limit(f, t, half, dir="-")
  if start != end and not invalid(start + end):
    rows.append(exact("주기 끝의 좌우 평균", (start + end) / 2))
  extra = {}
  try:
    with mp.workdps(25):
      functions = [compile_real(g, [t]) for g in (f, partial)]
      samples = []
      for i in range(201):
        point = real_value(half) * (i - 100) / 100
        data = [float(point), *[float(fn([point])) for fn in functions]]
        if any(not mp.isfinite(v) for v in data):
          raise ArithmeticError
        samples.append(data)
      extra["chart"] = {"labels": [str(t), "원함수", "부분합"], "rows": samples}
  except (ArithmeticError, ValueError, TypeError, Unsupported):
    proof.append("일부 표본을 평가하지 못해 경로를 생략했습니다.")
  return result("실수 푸리에 급수", rows, proof, **extra)


def both_sides(f, x, y, inverse):
  """Transform on both open half-lines and verify the common value at zero."""
  k = s.Dummy(positive=True)
  scale = 1 / (2 * s.pi) if inverse else s.S.One

  # SymPy uses cycles per unit. The inverse in angular units reverses the sign.
  def half(sign):
    expr = f.subs(x, -sign * x if inverse else sign * x)
    z = s.fourier_transform(expr, x, k)
    # A real odd signal has an imaginary spectrum. Keep it for inverse checks.
    if z.has(s.FourierTransform, s.Integral, s.zoo, s.nan, s.oo, -s.oo):
      return None
    return s.simplify(scale * z.subs(k, k / (2 * s.pi)))

  pos = half(1)
  neg = half(-1)
  if pos is None or neg is None:
    return None
  origin = scale * s.integrate(f, (x, -s.oo, s.oo))
  if origin.has(s.Integral, s.zoo, s.nan, s.oo, -s.oo) or any(
    s.simplify(v.subs(k, 0) - origin) != 0 for v in (pos, neg)
  ):
    return None
  if s.simplify(pos.subs(k, -k) - neg) == 0:
    return pos.subs(k, y)
  if s.simplify(pos - neg) == 0:
    return pos.subs(k, s.Abs(y))
  return s.Piecewise((neg.subs(k, -y), y < 0), (pos.subs(k, y), True))


def angular(f, t, w, inverse=False):
  proof = [
    r"순변환 핵 $e^{-i\omega t}$ · 역변환 핵 $e^{i\omega t}$ · 역변환 계수 $1/(2\pi)$ · 각주파수 "
    + str(w)
    + "의 단위는 rad/시간입니다. 연속시간 변환입니다."
  ]
  x, y = (w, t) if inverse else (t, w)
  if f != 0 and (
    f.is_polynomial(x)
    or f.func in (s.sin, s.cos)
    and f.args[0].is_polynomial(x)
    and s.degree(f.args[0], x) == 1
  ):
    return pending("일반함수 변환 없음 · 분포 의미 필요", proof)
  absolute = s.integrate(s.Abs(f), (x, -s.oo, s.oo))
  if absolute.is_finite is not True or absolute.has(s.Integral):
    return pending("절대수렴 미확인", proof)
  proof.append("절댓값 적분 " + inline(absolute))
  image = both_sides(f, x, y, inverse)
  if image is None:
    return pending("변환 미평가", proof)
  mode = "각주파수 역변환" if inverse else "각주파수 변환"
  rows = [row(latex(image), mode, choices=[] if image.has(s.I) else values(("", image)))]
  if image.has(s.I):
    proof.append(
      "허수단위 i를 포함하는 변환입니다. 실수식으로 다시 사용하는 기능은 제공하지 않습니다."
    )
  other = "순변환" if inverse else "역변환"
  r = s.Dummy(positive=True)
  try:
    back = both_sides(image, y, x, not inverse)
    verified = back is not None and all(
      s.simplify((back - f).subs(x, sign * r)) == 0 for sign in (-1, 1)
    )
  except (ArithmeticError, TypeError, ValueError, NotImplementedError):
    verified = False
  if verified:
    proof.append("양쪽 반축에서 각각 " + other + " 잔차 0을 확인했습니다.")
    rows.append(exact(other + " · 연속점에서 일치", f))
  else:
    rows.append(row("", other + " 검산 미확인", status="unresolved"))
  return result("연속 푸리에 역변환" if inverse else "연속 푸리에 변환", rows, proof)


def fourier(f, guards, opts):
  if not re.fullmatch("[a-zA-Z]", opts["time"]):
    raise Unsupported("시간 변수를 영문자 한 글자로 지정하세요.")
  t = symbol(opts["time"])
  inverse = opts["analysis"] == "각주파수 역변환"
  axis = axes(opts)[1] if inverse else t
  if f.is_Matrix or f.free_symbols - {axis}:
    raise Unsupported("선택한 입력 변수와 수치 상수만 사용하세요.")
  if guards:
    return pending("정의역과 수렴 미확인", ["원래 식의 정의역 조건을 확인하세요."])
  if opts["analysis"] == "실수 급수":
    return series(f, t, opts)
  return angular(f, *axes(opts), inverse=inverse)
