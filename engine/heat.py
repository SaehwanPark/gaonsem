"""One-dimensional diffusion with fixed end temperatures and explicit central differences."""

import math

import sympy as s

from .approximations import approximate_row
from .core import Unsupported, inline, result, symbol
from .distributions import exact
from .limits import endpoint
from .quadrature import compile_real


def heat(f, guards, options):
  x = symbol("x")
  length, alpha, left, right, end, dx, dt = [
    endpoint(options[k])
    for k in ("length", "diffusivity", "left", "right", "duration", "dx", "dt")
  ]
  if min(length, alpha, end, dx, dt) <= 0 or f.is_Matrix or f.free_symbols - {x}:
    raise Unsupported(
      "초기 온도식은 x의 함수입니다. 길이, 확산계수, 종료 시간과 격자 간격은 양수여야 합니다."
    )
  nx, nt = length / dx, end / dt
  if (
    not nx.is_Integer
    or not nt.is_Integer
    or not 2 <= nx <= 100
    or not 1 <= nt <= 50000
    or nx * nt > 1000000
  ):
    raise Unsupported(
      "길이와 시간은 간격으로 나누어떨어져야 합니다. 공간 2~100구간, 시간 최대 50,000단계, 곱 100만 이하입니다."
    )
  ratio = s.simplify(alpha * dt / dx**2)
  if ratio > s.S.Half:
    raise Unsupported("불안정한 격자입니다. 확산계수·Δt/Δx² ≤ 1/2가 되도록 Δt를 줄이세요.")
  if any(not s.Interval(0, length).is_subset(g.as_set()) for _, g in guards):
    raise Unsupported("막대 전체에서 정의되는 초기 온도식을 입력하세요.")
  nx, nt = int(nx), int(nt)
  locations = [float(i * dx) for i in range(nx + 1)]
  calc = compile_real(f, [x])
  values = [float(calc([v])) for v in locations]
  if (
    not all(
      math.isfinite(v) and abs(v) < 1e100
      for v in [*locations, *values, float(left), float(right), float(end)]
    )
    or float(dx) <= 0
    or float(dt) <= 0
  ):
    raise Unsupported("공간, 시간과 온도 범위를 확인하세요.")
  proof = [
    "시간 전진·공간 중앙차분 · 확산계수·Δt/Δx² = " + inline(ratio) + " ≤ 1/2",
    f"공간 {nx}구간, 시간 {nt}단계 · 처음과 끝을 포함해 최대 101개 시각을 저장합니다.",
  ]
  if abs(values[0] - float(left)) + abs(values[-1] - float(right)) > 1e-10:
    proof.append("초기값과 고정 온도가 다른 양 끝에서는 초기 시각부터 고정 온도를 우선합니다.")
  values[0], values[-1] = float(left), float(right)
  saved = {round(k * nt / 100) for k in range(101)}
  times = [0]
  grid = [values]
  r = float(ratio)
  for k in range(1, nt + 1):
    values = [
      values[0],
      *[values[j] + r * (values[j - 1] - 2 * values[j] + values[j + 1]) for j in range(1, nx)],
      values[-1],
    ]
    if k in saved:
      times.append(float(k * dt))
      grid.append(values)
  answers = [
    exact("안정성 비율", ratio),
    approximate_row(
      "종료 시각 중앙 근처 온도 · x = " + str(locations[nx // 2]), values[nx // 2]
    ),
  ]
  baseline = left + (right - left) * x / length
  fundamental = s.sin(s.pi * x / length)
  delta = s.simplify(f - baseline)
  amplitude = delta.subs(x, length / 2)
  if s.simplify(delta - amplitude * fundamental) == 0:
    solution = baseline + amplitude * s.exp(-alpha * (s.pi / length) ** 2 * end) * fundamental
    evaluate = compile_real(solution, [x])
    error = max(abs(u - float(evaluate([v]))) for v, u in zip(locations, values, strict=True))
    answers.append(approximate_row("종료 시각 최대 절대오차", error))
    proof.append(
      "고정 경계의 정상 분포와 첫 사인 모드의 해 "
      + inline(solution)
      + "를 모든 격자점에서 대조했습니다."
    )
  return result(
    "1차원 열방정식",
    answers,
    proof,
    heat={"positions": locations, "times": times, "values": grid},
  )
