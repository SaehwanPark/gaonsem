"""Step doubling with bounded adaptive work between requested output times."""

import mpmath as mp
import sympy as s

from .approximations import approximate_row
from .core import Unsupported, result, symbol
from .limits import endpoint
from .ode import DifferentialReader, boundary
from .quadrature import compile_real, real_value


def system(data):
  reader = DifferentialReader(data["context"])
  t = reader.t
  states = [symbol(name) for name in reader.functions]
  replace = dict(zip(reader.functions.values(), states, strict=True))
  fs = []
  for node, y in zip(data["es"], reader.functions.values(), strict=True):
    lhs, rhs = map(reader.read, node["args"])
    if lhs != y.diff(t) or rhs.has(s.Derivative):
      raise Unsupported("상태 순서에 맞춰 한 줄에 하나씩 y′=식 형태로 입력하세요.")
    fs.append(rhs.xreplace(replace))
  if reader.guards or data["assume"] or data["inherited"]:
    raise Unsupported("정의역 경계가 없는 명시적 연립식을 입력하세요.")
  return t, states, fs


def rk4(fn, t, z, h):
  k1 = fn(t, z)
  k2 = fn(t + h / 2, z + h * k1 / 2)
  k3 = fn(t + h / 2, z + h * k2 / 2)
  k4 = fn(t + h, z + h * k3)
  return z + h * (k1 + 2 * k2 + 2 * k3 + k4) / 6


def trajectory(fs, t, xs, initial, start, end, count, tol):
  functions = [compile_real(f, [t, *xs]) for f in fs]

  def fn(time, z):
    return mp.matrix([f([time, *z]) for f in functions])

  time = real_value(start)
  z = mp.matrix([real_value(v) for v in initial])
  step = (real_value(end) - time) / count
  h = step
  rows = [[float(time), *map(float, z)]]
  work = 0
  for i in range(1, count + 1):
    target = real_value(start) + i * step
    while time < target:
      h = min(h, target - time)
      if work >= 20000 or time + h == time or mp.norm(z) > 1e10:
        return rows, "발산 의심 또는 내부 스텝 한도", work
      work += 1
      try:
        coarse = rk4(fn, time, z, h)
        fine = rk4(fn, time + h / 2, rk4(fn, time, z, h / 2), h / 2)
        err = mp.norm(fine - coarse) / 15
        if not mp.isfinite(err) or any(mp.im(v) != 0 for v in fine):
          return rows, "실수 표본 계산 중단", work
      except (ArithmeticError, TypeError, ValueError):
        return rows, "정의역 또는 수치 오류", work
      limit = tol * (1 + mp.norm(fine))
      if err <= limit:
        z = fine + (fine - coarse) / 15
        time += h
      h *= min(2, max(0.1, 0.9 * (limit / err) ** 0.2)) if err else 2
    rows.append([float(time), *map(float, z)])
  return rows, "종료 시각 도달", work


def compare_linear(fs, t, xs, initial, start, rows):
  """Check the exact state transition before comparing RK samples."""
  functions = s.Matrix(fs)
  matrix = functions.jacobian(xs)
  if len(xs) > 2 or matrix.free_symbols or functions != matrix * s.Matrix(xs):
    raise Unsupported("기호해 비교는 최대 두 상태의 상수계수 선형 동차계에서 지원합니다.")
  origin = s.Matrix(initial)
  exact = ((matrix * (t - start)).exp() * origin).applyfunc(s.simplify)
  if (
    not (exact.diff(t) - matrix * exact).applyfunc(s.simplify).is_zero_matrix
    or not (exact.subs(t, start) - origin).applyfunc(s.simplify).is_zero_matrix
  ):
    raise Unsupported("기호해의 잔차 또는 초기값을 검증하지 못했습니다.")
  evaluators = [compile_real(expr, [t]) for expr in exact]
  error, compared = [], []
  for sample in rows:
    values = [float(fn([mp.mpf(sample[0])])) for fn in evaluators]
    error.append([sample[0], *[abs(a - b) for a, b in zip(values, sample[1:], strict=True)]])
    compared.append([*sample, *values])
  peak = max(max(row[1:]) for row in error)
  note = f"행렬지수 기호해의 초기값과 방정식 잔차를 검산했습니다. 출력 표본에서 상태별 최대 절대 차이 중 최댓값은 {peak:.4g}입니다. 표본은 배정밀도로 비교합니다."
  return (
    compared,
    note,
    {"labels": [str(t), *["절대 차이 " + str(x) for x in xs]], "rows": error},
  )


def ivp(data):
  t, xs, fs = system(data)
  opts = data["options"]
  conditions = [boundary(node) for node in data["boundary"]]
  if (
    len(conditions) != len(xs)
    or {c[0] for c in conditions} != {str(x) for x in xs}
    or any(c[1] or c[2] != conditions[0][2] for c in conditions)
  ):
    raise Unsupported("각 상태의 같은 시각 초기값을 한 번씩 지정하세요.")
  initial = {name: v for name, _, _, v in conditions}
  start = conditions[0][2]
  end, tol, n = [endpoint(opts[k]) for k in ("end", "tol", "samples")]
  if (
    end <= start
    or not n.is_Integer
    or not 1 <= n <= 1000
    or not s.Rational(1, 10**13) <= tol < 1
  ):
    raise Unsupported("더 큰 종료 시각, 출력 구간 1~1000, 오차 10⁻¹³ 이상 1 미만을 지정하세요.")
  with mp.workdps(28):
    rows, why, steps = trajectory(
      fs, t, xs, [initial[str(x)] for x in xs], start, end, int(n), real_value(tol)
    )
    last = rows[-1]
    title = "초기값 수치해" if len(rows) == n + 1 else "수치해 중단"
    summary = approximate_row(why + " · 마지막 유효 시각 " + str(last[0]), mp.matrix(last[1:]))
    proof = [
      f"4차 룽게–쿠타 단계 이분 · 내부 시도 {steps}회, 출력 {len(rows)}개 · 국소 오차 추정이며 전역 오차는 미확인입니다."
    ]
    labels = list(map(str, [t, *xs]))
    compare = {}
    if opts.get("reference") == "선형 동차계":
      rows, note, errors = compare_linear(fs, t, xs, [initial[str(x)] for x in xs], start, rows)
      proof.append(note)
      labels.extend("기호해 " + str(x) for x in xs)
      compare["charts"] = [errors]
    return result(title, [summary], proof, chart={"labels": labels, "rows": rows}, **compare)
