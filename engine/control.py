"""Real proper SISO models. Distinguish transfer poles from internal eigenvalues."""

import cmath
import math

import mpmath as mp
import sympy as s

from .approximations import approximate_row
from .core import Unsupported, inline, latex, result, row, symbol
from .distributions import exact
from .ivp import trajectory
from .laplace import causal
from .limits import endpoint
from .phase import matrix_input
from .quadrature import compile_real


def stability(poles):
  parts = [s.simplify(s.re(v)) for v in poles]
  if any(v.is_positive for v in parts):
    return "불안정 · 우반평면 극점"
  if any(v.is_zero for v in parts):
    return "허수축 극점 · 점근 안정 아님"
  return "안정" if all(v.is_negative for v in parts) else "안정성 미확인"


def roots(poly):
  if poly.degree() <= 0:
    return []
  poles = s.roots(poly, multiple=True)
  if len(poles) != poly.degree():
    raise Unsupported("극점을 모두 확인할 수 없습니다.")
  return poles


def realized(num, den):
  n = den.degree()
  a = s.zeros(n)
  for i in range(n - 1):
    a[i, i + 1] = 1
  direct = num.nth(n) / den.LC()
  c = s.zeros(1, n)
  for j in range(n):
    a[n - 1, j] = -den.nth(j) / den.LC()
    c[0, j] = (num.nth(j) - direct * den.nth(j)) / den.LC()
  return a, s.eye(n)[:, n - 1], c, direct


def step_response(model, formula, t, duration, proof):
  a, b, c, d = model
  states = [symbol("q_" + str(i + 1)) for i in range(a.rows)]
  fs = list(a * s.Matrix(states) + b)
  with mp.workdps(32):
    path, reason, _ = trajectory(
      fs, t, states, [s.S.Zero] * a.rows, s.S.Zero, duration, 80, 1e-8
    )
    samples = [
      [at, float(d) + sum(float(c[j]) * value for j, value in enumerate(point))]
      for at, *point in path
    ]
    proof.append("영 초기조건 · 단위 계단 · " + reason)
    if formula is not None:
      try:
        calc = compile_real(formula, [t])
        error = max(abs(y - calc([mp.mpf(at)])) for at, y in samples)
        proof.append("기호해와 수치 응답 사이의 표본 최대 절대오차 " + mp.nstr(error, 6))
      except (ValueError, ArithmeticError, TypeError, Unsupported):
        proof.append("기호해와의 수치 대조 미확인")
  return {"labels": ["시간 (초)", "계단 응답"], "rows": samples}


def bode(num, den, critical, omega, answers, proof):
  numerator = [float(v) for v in num.all_coeffs()]
  denominator = [float(v) for v in den.all_coeffs()]

  def poly(coefficients, w):
    value = 0j
    for v in coefficients:
      value = value * 1j * w + v
    return value

  def response(w):
    if any(math.isclose(w, c, rel_tol=1e-11) for c in critical):
      return None
    p, q = poly(numerator, w), poly(denominator, w)
    if p == 0 or q == 0:
      return None
    v = p / q
    return 20 * math.log10(abs(v)), math.degrees(cmath.phase(v))

  at = response(omega)
  if at:
    answers.extend([approximate_row("크기 (dB)", at[0]), approximate_row("위상 (°)", at[1])])
  else:
    answers.append(row("", "극점 또는 영점 · 유한한 dB와 위상 미정의", status="undefined"))
  proof.append(
    f"각주파수 {omega:g} rad/s에서 확인했습니다. 보드 선도는 0.01~100 rad/s의 로그 눈금, 크기는 20 log₁₀|G|, 위상은 주값입니다."
  )
  charts = []
  for j, label in enumerate(["크기 (dB)", "위상 (°)"]):
    path = []
    cuts = []
    for i in range(-100, 101):
      w = 10 ** (i / 50)
      out = response(w)
      if out is None:
        continue
      if path and (
        any(path[-1][0] < c < w for c in critical) or j == 1 and abs(path[-1][1] - out[j]) > 180
      ):
        cuts.append(len(path))
      path.append([w, out[j]])
    if path:
      charts.append(
        {"labels": ["각주파수 (rad/s)", label], "rows": path, "logX": True, "breaks": cuts}
      )
  return charts


def control(f, guards, opts, transfer_axis=None):
  z = symbol("s") if transfer_axis is None else transfer_axis
  t = symbol("t")
  duration = endpoint(opts["duration"])
  omega = float(endpoint(opts["omega"]))
  if not 0 < duration <= 100 or not 1e-8 <= omega <= 1e8:
    raise Unsupported("응답 시간은 0초 초과 100초 이하, 각주파수는 10⁻⁸~10⁸ rad/s입니다.")
  mode = opts["representation"]
  model = None
  proof = []
  hidden = []
  if mode == "상태행렬 A":
    a = f if f.is_Matrix else s.Matrix([f])
    n = a.rows
    if n != a.cols or n > 4 or a.free_symbols or guards or not all(v.is_real for v in a):
      raise Unsupported("A는 4차 이하 실수 정사각행렬로 입력하세요.")
    b = matrix_input(opts["B"], n, 1)
    c = matrix_input(opts["C"], 1, n)
    d = endpoint(opts["D"])
    model = a, b, c, d
    f = (c * (z * s.eye(n) - a).inv() * b)[0] + d
    hidden = list(a.eigenvals(multiple=True))
    proof.append("내부 모드 " + inline(s.Tuple(*hidden)) + " · " + stability(hidden))
  else:
    if f.is_Matrix or f.free_symbols - {z} or not f.is_rational_function(z):
      raise Unsupported("s의 실수 유리 전달함수를 입력하세요.")
    for origin, test in dict.fromkeys(guards):
      if origin != "domain" or not isinstance(test, s.Unequality) or test.free_symbols - {z}:
        raise Unsupported("전달함수의 분모 이외 가정을 비우세요.")
      polynomial = s.together(test.lhs - test.rhs).as_numer_denom()[0]
      if polynomial.is_polynomial(z) and s.degree(polynomial, z) <= 4:
        hidden.extend(roots(s.Poly(polynomial, z)))
  g = s.cancel(f)
  num, den = [s.Poly(v, z) for v in s.fraction(g)]
  if (
    den.degree() > 4
    or num.degree() > den.degree()
    or not all(v.is_real for v in num.all_coeffs() + den.all_coeffs())
  ):
    raise Unsupported("분모 차수 4 이하의 실수 고유 전달함수를 입력하세요.")
  poles = roots(den)
  for pole in poles:
    if pole in hidden:
      hidden.remove(pole)
  answers = [
    exact("전달함수 G(s)", g, guards),
    row(
      latex(s.Tuple(*poles)) if poles else r"\varnothing", "입출력 극점 · " + stability(poles)
    ),
  ]
  title = "연속시간 선형계 · 입출력 " + stability(poles)
  if hidden:
    title += " · 내부 " + stability(poles + hidden) if model else " · 내부 안정성 별도 확인"
    label = "가려진 내부 모드" if model else "약분된 분모의 근 · 내부 안정성 별도 확인"
    answers.append(row(latex(s.Tuple(*hidden)), label + " · " + stability(hidden)))
  formula = causal(g / z, z, t)
  if formula.has(s.Heaviside, s.InverseLaplaceTransform, s.DiracDelta):
    answers.append(row("", "계단 응답 기호식 미확인", status="unresolved"))
    formula = None
  else:
    answers.append(exact("단위 계단 응답", formula, [("branch", t >= 0)]))
  chart = (
    step_response(model or realized(num, den), formula, t, duration, proof)
    if model or den.degree()
    else {
      "labels": ["시간 (초)", "계단 응답"],
      "rows": [[0, float(g)], [float(duration), float(g)]],
    }
  )
  critical = [float(abs(s.im(v))) for v in poles + roots(num) if s.re(v).is_zero and v != 0]
  charts = bode(num, den, critical, omega, answers, proof)
  return result(title, answers, proof, chart=chart, charts=charts)
