"""Direct DFT of short uniformly sampled real signals, in Hz."""

import cmath
import math
import time

import mpmath as mp

from .approximations import approximate_row
from .core import Unsupported, result
from .limits import endpoint
from .statistics import observations


def dft(signal, reverse=False):
  n = len(signal)
  roots = [cmath.exp((1 if reverse else -1) * 2j * math.pi * k / n) for k in range(n)]
  divisor = n if reverse else 1
  return [sum(z * roots[j * k % n] for j, z in enumerate(signal)) / divisor for k in range(n)]


def analyze(signal, rate):
  n = len(signal)
  values = dft(signal)
  restored = dft(values, True)
  error = max(abs(a - b) for a, b in zip(signal, restored, strict=True))
  tolerance = max(map(abs, signal)) * 1e-12
  bins = []
  for k in range(n // 2 + 1):
    weight = 1 if k == 0 or k * 2 == n else 2
    amplitude = weight * abs(values[k]) / n
    bins.append(
      (
        k * rate / n,
        amplitude,
        cmath.phase(values[k]) if amplitude > tolerance else None,
      )
    )
  return bins, error, restored


def spectrum(f, guards, sample, opts):
  table, names, proof = observations(f, guards, sample)
  n, k = table.shape
  rate = endpoint(opts["rate"])
  if rate * 10**12 < 1 or rate > 10**12 or n < 2:
    raise Unsupported("2~200개 표본과 10⁻¹²~10¹² Hz의 양의 표본률을 입력하세요.")
  signal = endpoint(opts["signal"]) if "signal" in opts else k
  clock = endpoint(opts["clock"]) if "clock" in opts else (1 if k >= 2 else 0)
  if signal not in range(1, k + 1) or clock not in range(k + 1) or signal == clock:
    raise Unsupported("신호와 시간의 열 번호를 중복 없이 지정하세요.")

  def column(index):
    name = names[int(index) - 1]
    return f"열 ‘{name}’" if sample else name

  if clock:
    instants = table.col(int(clock) - 1)
    if any(abs(float((instants[j] - instants[j - 1]) * rate - 1)) > 1e-9 for j in range(1, n)):
      raise Unsupported(
        "시간 간격이 불균일하거나 표본률과 일치하지 않습니다. 시간 단위는 초입니다."
      )
    proof.append("시간 " + column(clock) + " · 간격과 표본률 곱의 허용오차 10⁻⁹")
  elif sample and any(
    b != a + 1 for a, b in zip(sample["used"][:-1], sample["used"][1:], strict=True)
  ):
    raise Unsupported(
      "중간에 결측 행이 있어 시간 간격을 확인할 수 없습니다. 시간 열도 함께 선택하세요."
    )
  source = table.col(int(signal) - 1)
  data = list(map(float, source))
  if any(v == 0 and a.is_zero is not True for v, a in zip(data, source, strict=True)):
    raise Unsupported("신호가 너무 작아 0과 구분할 수 없습니다. 단위를 바꾸세요.")
  if not all(math.isfinite(x) and abs(x) <= 1e120 for x in data):
    raise Unsupported("신호의 크기를 줄이세요.")
  rate = float(rate)
  start = time.perf_counter()
  bins, error, restored = analyze(data, rate)
  duration = (time.perf_counter() - start) * 1000
  proof.extend(
    [
      f"신호 {column(signal)} · 표본률 {rate:g} Hz · 나이퀴스트 한계 {rate / 2:g} Hz · 변환과 복원 {duration:.3g} ms",
      "첫 표본을 위상 기준으로 순변환 지수 −2πijk/N, 역변환에 1/N을 사용합니다. 단측 진폭은 |X|/N에서 DC 및 짝수 길이의 나이퀴스트 성분을 제외하고 두 배입니다.",
      "표본 구간에 정수 주기가 들어맞지 않으면 누설이 생기며 한계 이상의 주파수는 구분하기 어렵습니다. 진폭에는 반올림 오차가 포함됩니다. 신호 최대 크기의 10⁻¹² 이하 진폭에서는 위상이 미정의입니다.",
    ]
  )
  report = {
    "headers": ["주파수 (Hz)", "단측 진폭", "위상 (rad)"],
    "rows": [
      [f"{hz:.10g}", f"{a:.10g}", "미정의" if phase is None else f"{phase:.10g}"]
      for hz, a, phase in bins
    ],
  }
  chart = {
    "labels": ["주파수 (Hz)", "단측 진폭"],
    "rows": [[hz, a] for hz, a, _ in bins],
    "discrete": True,
  }
  rows = [
    approximate_row("역변환 최대 절대오차", error),
    approximate_row("복원 신호", mp.matrix([v.real for v in restored])),
  ]
  return result("단측 이산 스펙트럼", rows, proof, report=report, chart=chart)
