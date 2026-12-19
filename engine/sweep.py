"""A bounded exact sweep is one worker job, with checkpoints for cancellation."""

import json
import math

import sympy as s

from .core import Reader, Unsupported, checked, inline, invalid, result, row, values
from .extrema import domain_of
from .limits import endpoint


def points(opts):
  if opts["sequence"] == "목록":
    reader = Reader()
    data = reader.read(opts["list"])
    if (
      not data.is_Matrix
      or min(data.shape) != 1
      or reader.guards
      or data.free_symbols
      or len(data) > 200
      or not all(v.is_real for v in data)
    ):
      raise Unsupported("목록은 실수 1~200개의 행 또는 열벡터입니다.")
    return list(data)
  start, stop, step = [endpoint(opts[k]) for k in ("start", "stop", "step")]
  if (
    not all(v.is_Rational for v in (start, stop, step))
    or step == 0
    or (stop - start) / step < 0
  ):
    raise Unsupported("유리수 범위와 진행 방향에 맞는 0이 아닌 간격을 지정하세요.")
  count = s.floor((stop - start) / step) + 1
  if not 1 <= count <= 200:
    raise Unsupported("반복은 200행까지 가능합니다.")
  return [start + i * step for i in range(int(count))]


def connects(domain, a, b):
  if domain is s.S.Reals:
    return True
  try:
    return s.Interval(min(a, b), max(a, b)).is_subset(domain) is True
  except (TypeError, ValueError, ArithmeticError, NotImplementedError):
    return False


def coordinates(a, b):
  try:
    pair = [float(a), float(b)]
    for raw, value in zip((a, b), pair, strict=True):
      if (
        not math.isfinite(value) or abs(value) > 1e300 or value == 0 and raw.is_zero is not True
      ):
        return None
    return pair
  except (TypeError, ValueError, ArithmeticError):
    return None


def sweep(f, x, guards, opts, progress=None):
  if f.is_Matrix or f.free_symbols - {x}:
    raise Unsupported("반복할 매개변수를 하나 고르고 나머지 기호에 값을 지정하세요.")
  samples = points(opts)
  table = [[str(z), "", "미계산", ""] for z in samples]
  path = []
  pairs = []
  cuts = []

  def report(k):
    proof = [
      "원식 "
      + inline(f)
      + " · 행마다 원래 정의역과 조건을 확인합니다. 입력과 결과는 반올림 전에 저장하고 그래프에만 근사를 사용합니다.",
      "표본 사이의 연속성을 확인한 구간만 잇습니다. 그래프 범위를 벗어난 값도 표에 보존합니다.",
    ]
    extra = {"report": {"headers": [str(x), "결과", "상태", "조건"], "rows": table}}
    if path:
      extra["chart"] = {
        "labels": [str(x), "계산값"],
        "rows": path,
        "discrete": True,
        "breaks": cuts,
      }
    choices = values(("", s.Matrix(pairs))) if pairs and k == len(samples) else []
    return result(
      f"매개변수 반복 · {k}/{len(samples)}행 완료",
      [row("", f"유효한 수치 쌍 {len(pairs)}행", choices=choices)],
      proof,
      **extra,
    )

  gap = False
  if progress:
    progress(json.dumps(report(0), allow_nan=False))
  try:
    domain = domain_of(f, x, [test for _, test in guards])
  except (TypeError, ValueError, ArithmeticError, NotImplementedError):
    domain = s.EmptySet
  for i, z in enumerate(samples):
    point = {x: z}
    restrictions = " · ".join(str(g) for _, g in guards)
    try:
      tests = checked(guards, point)
      value = f.subs(point)
      if isinstance(tests, dict) or invalid(value) or value.is_real is False:
        status = tests["title"] if isinstance(tests, dict) else "정의되지 않음"
        table[i] = [str(z), "—", status, restrictions]
        gap = True
      elif tests[0] or value.is_real is not True:
        table[i] = [str(z), str(value), "조건 미확인", restrictions]
        gap = True
      else:
        pairs.append([z, value])
        pair = coordinates(z, value)
        status = "완료" if pair else "완료 · 그래프 범위 밖"
        table[i] = [str(z), str(value), status, restrictions or "충족"]
        if pair:
          if path and (gap or not connects(domain, samples[i - 1], z)):
            cuts.append(len(path))
          path.append(pair)
        gap = pair is None
    except (TypeError, ValueError, ArithmeticError, NotImplementedError):
      table[i] = [str(z), "—", "수치 평가 실패", restrictions]
      gap = True
    if progress and (i == 0 or (i + 1) % 10 == 0) and i + 1 < len(samples):
      progress(json.dumps(report(i + 1), allow_nan=False))
  return report(len(samples))
