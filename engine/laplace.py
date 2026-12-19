"""One-sided Laplace transforms with explicit causal and initial-value conventions."""

import re

import sympy as s

from .core import Reader, Unsupported, inline, invalid, latex, result, row, symbol
from .distributions import exact
from .ode import DifferentialReader, boundary


def axes(options):
  keys = [options["time"], options["image"]]
  if len(set(keys)) != 2 or any(not re.fullmatch("[a-zA-Z]", k) for k in keys):
    raise Unsupported("시간과 변환 변수에 서로 다른 영문자 한 글자를 지정하세요.")
  return tuple(map(symbol, keys))


def unresolved(expr, proof):
  return result(
    "변환 미평가", [row(latex(expr), "변환 또는 수렴 조건 미확인", status="unresolved")], proof
  )


def causal(f, z, t):
  answer = s.inverse_laplace_transform(s.cancel(f), z, t)
  return s.simplify(answer.xreplace({s.Heaviside(t): s.S.One}))


def initial_value(data, t, z, proof):
  reader = DifferentialReader(data["context"])
  y = next(iter(reader.functions.values()))
  if str(z) in reader.functions:
    raise Unsupported("미지 함수와 변환 변수를 구분하세요.")
  equation = reader.equation(data["es"][0]).expand()
  order = s.ode_order(equation, y)
  if order not in (1, 2) or equation.free_symbols - {t} or reader.guards:
    raise Unsupported("수치 상수 계수 1·2차 선형 방정식을 입력하세요.")
  conditions = [boundary(node) for node in data["boundary"]]
  if (
    len(conditions) != order
    or {k for _, k, _, _ in conditions} != set(range(order))
    or any(a != 0 for _, _, a, _ in conditions)
  ):
    raise Unsupported("차수에 맞게 원점에서의 함수값과 필요한 도함숫값을 지정하세요.")
  initial = {k: v for _, k, _, v in conditions}
  image = s.Function(str(y.func).upper())(z)
  rest = equation
  terms = []
  for k in reversed(range(order + 1)):
    derivative = y.diff(t, k)
    coefficient = equation.coeff(derivative)
    if coefficient.has(t, y) or k == order and coefficient == 0:
      raise Unsupported("상수 계수 선형 방정식을 입력하세요.")
    rest -= coefficient * derivative
    if coefficient:
      terms.append(
        coefficient * (z**k * image - sum(z ** (k - 1 - i) * initial[i] for i in range(k)))
      )
  if rest.has(y):
    raise Unsupported("미지 함수의 비선형 항이 있습니다.")
  transform = s.laplace_transform(rest, t, z, noconds=True)
  if transform.has(s.LaplaceTransform):
    raise Unsupported("입력항을 변환하지 못했습니다.")
  proof.append(
    "초기값을 뺀 변환 방정식 " + inline(s.Eq(s.Add(*terms, transform, evaluate=False), 0))
  )
  # Irrational coefficients can leave the initial terms grouped with the transform.
  equation_z = s.expand_mul(sum(terms)) + transform
  image_value = s.cancel(-equation_z.subs(image, 0) / equation_z.coeff(image))
  return image_value, (equation, y, initial)


def laplace(data):
  opts = data["options"]
  t, z = axes(opts)
  proof = [
    "단측 변환 · 시간 0 이전은 0으로 두고 원점은 오른쪽 극한값을 사용합니다. 수렴 영역은 복소 변수의 실수부로 표시합니다."
  ]
  mode = opts["direction"]
  if data["assume"] or data["inherited"]:
    raise Unsupported("추가 가정이 없는 실수 함수로 입력하세요.")
  ivp = None
  input_guards = []
  if mode == "초기값 문제":
    image, ivp = initial_value(data, t, z, proof)
  else:
    reader = Reader()
    f = reader.read(data["es"][0])
    axis = t if mode == "순변환" else z
    if f.is_Matrix or f.free_symbols - {axis} or invalid(f):
      raise Unsupported("선택한 변수와 수치 상수만 사용하세요.")
    if mode == "순변환":
      if any(not s.Interval.open(0, s.oo).is_subset(g.as_set()) for _, g in reader.guards):
        return unresolved(f, proof)
      original = f
      image, abscissa, condition = s.laplace_transform(f, t, z)
      if image.has(s.LaplaceTransform) or condition != s.true or invalid(image):
        return unresolved(image, proof)
    else:
      input_guards = reader.guards
      image = s.cancel(f)
  if not image.is_rational_function(z):
    if mode != "순변환":
      return unresolved(image, proof)
    restored = None
  else:
    restored = causal(image, z, t)
    if restored.has(s.InverseLaplaceTransform, s.DiracDelta, s.Heaviside):
      return unresolved(restored, proof)
    forward, plane, condition = s.laplace_transform(restored, t, z)
    if condition != s.true or s.simplify(forward - image) != 0:
      return unresolved(forward, proof)
    if mode == "순변환":
      if s.simplify(restored - original) != 0:
        return unresolved(restored, proof)
    else:
      abscissa = plane
    proof.append("순변환·역변환의 잔차가 0입니다.")
  if ivp:
    equation, y, initial = ivp
    if s.simplify(equation.subs(y, restored).doit()) != 0 or any(
      s.simplify(restored.diff(t, k).subs(t, 0) - v) != 0 for k, v in initial.items()
    ):
      return unresolved(restored, proof)
    proof.append("시간 영역에서 원식과 모든 원점 조건을 검산했습니다.")
  guards = [] if abscissa == -s.oo else [("branch", z > abscissa)]
  roc = r"\operatorname{Re}(" + latex(z) + ")>" + latex(abscissa) if guards else r"\mathbb{C}"
  if input_guards:
    proof.append(
      "수렴 반평면은 복원한 시간 함수의 변환 기준입니다. 변환식을 다시 쓸 때는 약분 전 입력의 정의 조건도 확인합니다."
    )
  answers = [exact("라플라스 변환", image, [*input_guards, *guards]), row(roc, "수렴 반평면")]
  if restored is not None:
    answers.append(
      exact("초기값 해" if ivp else "인과적 역변환", restored, [("branch", t >= 0)])
    )
  return result("단측 라플라스 · " + mode, answers, proof)
