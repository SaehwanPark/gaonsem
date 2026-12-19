"""Fixed points and paths for discrete time."""

import re

import mpmath as mp
import sympy as s

from .core import Reader, Unsupported, checked, inline, latex, result, row, symbol, values
from .limits import endpoint
from .phase import classify
from .quadrature import compile_real, real_value


def recurrence(f, guards, options):
  names = [n.strip() for n in options["state"].split(",")]
  if (
    not 1 <= len(names) <= 6
    or len(set(names)) != len(names)
    or not all(re.fullmatch("[a-zA-Z]", n) for n in names)
  ):
    raise Unsupported("서로 다른 현재 상태 문자를 1~6개 입력하세요.")
  xs = list(map(symbol, names))
  reader = Reader()
  initial = reader.read(options["initial"])
  if not initial.is_Matrix:
    initial = s.Matrix([initial])
  n = endpoint(options["periods"])
  if not n.is_Integer or not 1 <= n <= 1000:
    raise Unsupported("기간은 1~1000으로 지정하세요.")
  fs = f if f.is_Matrix else s.Matrix([f])
  if (
    fs.shape != (len(xs), 1)
    or initial.shape != fs.shape
    or initial.free_symbols
    or reader.guards
    or fs.free_symbols - set(xs)
  ):
    raise Unsupported("상태, 다음 값과 초기 상태의 차원 및 수치 입력을 확인하세요.")
  jac = fs.jacobian(xs)
  if len(xs) > 1 and jac.free_symbols:
    raise Unsupported("벡터 점화식은 선형계에서 지원합니다.")
  equations = fs - s.Matrix(xs)
  proof = ["정상상태에 대입해 잔차를 확인하고 이산시간 고유값의 절댓값을 1과 비교합니다."]
  answers = []
  try:
    if len(xs) == 1:
      roots = s.solveset(equations[0], xs[0], domain=s.S.Reals)
      points = [{xs[0]: z} for z in s.ordered(roots)] if isinstance(roots, s.FiniteSet) else []
    else:
      points = s.solve(list(equations), xs, dict=True)
    for point in points:
      if any(x not in point or point[x].is_real is not True for x in xs):
        continue
      if isinstance(checked(guards, point), dict) or equations.subs(point).applyfunc(
        s.simplify
      ) != s.zeros(len(xs), 1):
        continue
      value = s.Matrix([point[x] for x in xs]) if len(xs) > 1 else point[xs[0]]
      j = jac.subs(point)
      if j.has(s.zoo, s.nan, s.oo, -s.oo, s.sign) or not all(v.is_real for v in j):
        label = "미분 불능 또는 미확인"
      else:
        label, eigen = classify(j, True)
        proof.append(inline(value) + "에서 고유값 " + inline(s.Tuple(*eigen)))
      answers.append(row(latex(value), "정상상태 후보 · " + label, choices=values(("", value))))
  except (NotImplementedError, TypeError, ValueError):
    proof.append("나머지 정상상태 미확인")
  if not answers:
    answers.append(row("", "고립 정상상태 미확인", status="unresolved"))
  samples = []
  with mp.workdps(35):
    functions = [compile_real(e, xs) for e in fs]
    z = list(map(real_value, initial))
    for i in range(int(n) + 1):
      try:
        if any(v.imag or abs(v) > 1e12 or not mp.isfinite(v) for v in z):
          break
        if guards:
          at = dict(zip(xs, [s.Rational(mp.nstr(v, 35)) for v in z], strict=True))
          if any(test.subs(at) is not s.true for _, test in guards):
            break
        samples.append([i, *map(float, z)])
        if i < n:
          z = [fn(z) for fn in functions]
      except (ArithmeticError, ValueError, TypeError):
        break
  if not samples:
    raise Unsupported("초기 상태의 실수 정의역을 확인하세요.")
  if len(samples) < n + 1:
    proof.append("실수 범위 이탈 또는 크기 한도 10¹² 초과 · 마지막 기간 " + str(samples[-1][0]))
  return result(
    "이산 경로" if len(samples) == n + 1 else "경로 중단",
    answers,
    proof,
    chart={"labels": ["기간", *names], "rows": samples, "discrete": True},
  )
