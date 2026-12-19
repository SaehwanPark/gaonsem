"""Budgeted real quadrature with independent precision and refinement checks."""

import mpmath as mp
import sympy as s

from .core import Unsupported, result, row
from .limits import endpoint


def real_value(expr):
  if expr in (s.oo, -s.oo):
    return mp.inf if expr == s.oo else -mp.inf
  if expr.is_Rational:
    return mp.mpf(int(expr.p)) / int(expr.q)
  return mp.mpf(str(expr.evalf(mp.mp.dps + 6, strict=True)))


def compile_real(expr, variables):
  if expr in variables:
    i = variables.index(expr)
    return lambda z: z[i]
  if not expr.free_symbols:
    number = real_value(expr)
    return lambda z: number
  children = [compile_real(t, variables) for t in expr.args]
  if expr.is_Add:
    return lambda z: mp.fsum(child(z) for child in children)
  if expr.is_Mul:
    return lambda z: mp.fprod(child(z) for child in children)
  if expr.is_Pow:
    return lambda z: mp.power(children[0](z), children[1](z))
  funcs = {
    s.sin: mp.sin,
    s.cos: mp.cos,
    s.tan: mp.tan,
    s.log: mp.log,
    s.exp: mp.exp,
    s.Abs: abs,
    s.sinh: mp.sinh,
    s.cosh: mp.cosh,
    s.tanh: mp.tanh,
    s.asin: mp.asin,
    s.acos: mp.acos,
    s.atan: mp.atan,
  }
  if expr.func in funcs:
    return lambda z: funcs[expr.func](children[0](z))
  raise Unsupported("수치 평가할 수 없는 연산 또는 미지정 매개변수가 있습니다.")


class BudgetExceeded(Exception):
  pass


def quadrature(f, x, parts, options, orientation, proof, guards):
  tolerance = endpoint(options["tolerance"])
  budget = endpoint(options["budget"])
  if (
    not s.Rational(1, 10**50) <= tolerance < 1
    or not budget.is_Integer
    or not 1 <= budget <= 100000
  ):
    raise Unsupported("목표 절대오차는 10⁻⁵⁰ 이상 1 미만, 평가 횟수는 1~100000으로 지정하세요.")
  digits = max(15, int(s.ceiling(-s.log(tolerance, 10))) + 4)
  used = 0

  def evaluate(precision):
    nonlocal used
    with mp.workdps(precision):
      fn = compile_real(f, [x])

      def sample(t):
        nonlocal used
        if used >= budget:
          raise BudgetExceeded
        used += 1
        return fn([t])

      value = error = mp.mpf(0)
      for part in parts:
        a, b = map(real_value, [part.start, part.end])
        v, e = mp.quad(sample, [a, b], method="tanh-sinh", error=True, maxdegree=8)
        value += v
        error += abs(e)
      return orientation * value, error

  proof.append(
    "이중지수 적분법(tanh–sinh) · 두 정밀도의 차이와 구간별 오차 추정치를 비교합니다. 엄밀한 상계는 아닙니다."
  )
  try:
    low, _ = evaluate(2 * digits + 10)
    with mp.workdps(2 * digits + 26):
      high, estimate = evaluate(mp.mp.dps)
      decimal = mp.nstr(high, digits)
      error = max(abs(high - low), estimate) + abs(high - mp.mpf(decimal))
      proof.append(f"평가 {used}회 · 추정 절대오차 {mp.nstr(error, 6)} · 목표 {tolerance}")
      if mp.isfinite(high) and error <= real_value(tolerance):
        return result(
          "수치적분 · 추정 오차 충족",
          [
            row(
              "",
              "근사",
              guards,
              approximate={"decimal": decimal, "digits": digits, "guaranteed": False},
            )
          ],
          proof,
          "numeric",
        )
  except BudgetExceeded:
    proof.append(f"평가 예산 {used}회를 소진했습니다.")
  except (ValueError, ArithmeticError, TypeError):
    proof.append("실수 표본을 얻지 못했습니다.")
  return result(
    "수렴 미확인", [row("", "평가 횟수 또는 구간을 조정하세요.", status="unresolved")], proof
  )
