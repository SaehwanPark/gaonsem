"""Bracketed bisection and local Newton iteration with an original-domain check."""

import mpmath as mp
import sympy as s

from .approximations import approximate_row
from .core import Reader, Unsupported, result, row
from .limits import endpoint
from .quadrature import compile_real, real_value


def failed(reason, step):
  return result(
    "근 탐색 미확인",
    [row("", reason, status="unresolved")],
    [f"{step}회 반복 · 구간이나 초깃값을 조정하세요."],
  )


def roots(fs, xs, guards, opts):
  digits, steps = map(endpoint, [opts["accuracy"], opts["iterations"]])
  if not (digits.is_Integer and 1 <= digits <= 60 and steps.is_Integer and 1 <= steps <= 1000):
    raise Unsupported("목표 자릿수는 1~60, 반복 한도는 1~1000으로 입력하세요.")
  with mp.workdps(int(digits) + 30):
    funcs = [compile_real(f, xs) for f in fs]
    tolerance = mp.mpf(10) ** (-int(digits))
    bracket = opts["search"] == "구간"
    step = 0
    try:
      if bracket:
        if len(xs) != 1:
          raise Unsupported("연립식에는 초깃값 열벡터를 사용하세요.")
        a, b = map(endpoint, [opts["left"], opts["right"]])
        if a >= b:
          return failed("구간의 양 끝을 확인하세요.", 0)
        interval = s.Interval(a, b)
        domain = s.calculus.util.continuous_domain(fs[0], xs[0], interval)
        for _, test in guards:
          domain = domain.intersect(test.as_set())
        if domain != interval:
          return failed("구간에 제외점 또는 특이점이 있습니다.", 0)
        lo, hi = real_value(a), real_value(b)
        fl, fh = funcs[0]([lo]), funcs[0]([hi])
        if fl * fh > 0:
          return failed("양 끝의 부호가 같습니다.", 0)
        z = [lo if fl == 0 else hi if fh == 0 else (lo + hi) / 2]
      else:
        reader = Reader()
        seed = reader.read(opts["seed"])
        if reader.guards or seed.free_symbols or (seed.is_Matrix and seed.cols != 1):
          return failed("실수 초깃값을 확인하세요.", 0)
        z = [real_value(v) for v in (seed if seed.is_Matrix else [seed])]
        if len(z) != len(xs):
          return failed("초깃값 차원이 다릅니다.", 0)
        jac = [[compile_real(f.diff(x), xs) for x in xs] for f in fs]
      change = mp.inf
      for step in range(int(steps) + 1):
        values = [fn(z) for fn in funcs]
        residual = max(map(abs, values))
        if residual == 0 or (residual < tolerance and change < tolerance):
          point = dict(zip(xs, [s.Rational(mp.nstr(v, mp.mp.dps)) for v in z], strict=True))
          if any(test.subs(point) is not s.true for _, test in guards):
            return failed("후보가 원식의 조건을 위반합니다.", step)
          label = "이분법" if bracket else "뉴턴법"
          proof = [
            f"{label} {step}회 반복 · 최대 절대잔차 {mp.nstr(residual, 8)} · 목표 10^(-{digits})",
            "잔차와 이동량 기준 충족 또는 잔차 0 · 다른 해의 존재 여부와 정확도는 미확인입니다.",
          ]
          return result(
            "수치 근 후보",
            [
              approximate_row(str(x), v, digits=int(digits) + 6)
              for x, v in zip(xs, z, strict=True)
            ],
            proof,
          )
        if step == steps:
          break
        if bracket:
          if fl * values[0] <= 0:
            hi = z[0]
          else:
            lo, fl = z[0], values[0]
          change = (hi - lo) / 2
          z = [(lo + hi) / 2]
        else:
          delta = mp.lu_solve(
            mp.matrix([[entry(z) for entry in r] for r in jac]), mp.matrix(values)
          )
          change = max(map(abs, delta))
          z = [v - d for v, d in zip(z, delta, strict=True)]
      return failed("반복 한도 도달", step)
    except Unsupported:
      raise
    except (ValueError, ArithmeticError, TypeError, NotImplementedError):
      return failed("정의역 또는 야코비안 검사 실패", step)
