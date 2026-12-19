"""Exact arithmetic on selected observations. Sample metadata survives row exclusion."""

from itertools import combinations

import sympy as s

from .core import Unsupported, result, row
from .distributions import exact


def observations(f, guards, sample=None, vector=True, max_columns=8):
  if not f.is_Matrix:
    f = s.Matrix([f])
  if not sample and vector and f.rows == 1:
    f = f.T
  n, k = f.shape
  if guards or f.free_symbols or not all(x.is_real is True and x.is_finite for x in f):
    raise Unsupported("관측값은 유한한 실수로 입력하세요.")
  if n > 200 or k > max_columns:
    raise Unsupported("관측값을 200행, " + str(max_columns) + "열 이내로 입력하세요.")
  names = sample["columns"] if sample else ["열 " + str(i + 1) for i in range(k)]
  proof = [str(n) + "행 사용"]
  if sample:
    used, excluded = sample["used"], sample["excluded"]
    if (
      len(names) != k
      or len(used) != n
      or sorted(used + excluded) != list(range(1, n + len(excluded) + 1))
    ):
      raise Unsupported("자료 열과 사용 행을 다시 선택하세요.")
    proof.append("선택 열 전체에 값이 있는 행 사용 · " + ", ".join(map(str, used)))
    if excluded:
      proof.append("결측 제외 행 · " + ", ".join(map(str, excluded)))
  return f, names, proof


def centered(column):
  mean = sum(column) / len(column)
  deviations = [v - mean for v in column]
  return mean, deviations, s.simplify(sum(v * v for v in deviations))


def describe(f, guards, sample):
  matrix, names, proof = observations(f, guards, sample)
  n = matrix.rows
  answers = [exact("사용 행 수", s.Integer(n))]
  columns = []
  for j, name in enumerate(names):
    # Keep row pairs intact for covariance. Only the median needs order statistics.
    column = matrix.col(j)
    mean, d, ss = centered(column)
    data = sorted(column)
    median = (data[(n - 1) // 2] + data[n // 2]) / 2
    columns.append((d, ss))
    answers.extend([exact(name + " 평균", mean), exact(name + " 중앙값", median)])
    for mode, denom in [("표본", n - 1), ("모집단", n)]:
      label = name + " " + mode
      if denom:
        answers.extend(
          [exact(label + "분산", ss / denom), exact(label + " 표준편차", s.sqrt(ss / denom))]
        )
      else:
        answers.append(
          row("", label + "분산·표준편차 미정의 · 관측치 2개 필요", status="undefined")
        )
  for a, b in combinations(range(matrix.cols), 2):
    label = names[a] + " · " + names[b] + " "
    dx, sx = columns[a]
    dy, sy = columns[b]
    product = sum(v * w for v, w in zip(dx, dy, strict=True))
    answers.append(exact(label + "모집단 공분산", product / n))
    answers.append(
      exact(label + "표본 공분산", product / (n - 1))
      if n > 1
      else row("", label + "표본 공분산 미정의", status="undefined")
    )
    answers.append(
      exact(label + "상관계수", s.simplify(product / s.sqrt(sx * sy)))
      if sx * sy != 0
      else row("", label + "상관계수 미정의 · 상수 열", status="undefined")
    )
  proof.append(
    "분산과 공분산은 표본에서 n−1, 모집단에서 n으로 나눕니다. 표준편차는 분산의 제곱근이며 상관계수는 피어슨 방식입니다."
  )
  return result("기술통계", answers, proof)
