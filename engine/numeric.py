"""Certify decimal rounding by comparing both endpoints, never by repeated agreement."""

from decimal import ROUND_HALF_EVEN, Decimal, localcontext

import mpmath as mp
import sympy as s

from .core import Unsupported


def interval(expr):
  iv = mp.iv
  if expr is s.pi:
    return iv.pi
  if expr is s.E:
    return iv.e
  if expr.is_Rational:
    return iv.mpf(int(expr.p)) / iv.mpf(int(expr.q))
  if expr.is_Add:
    return sum(map(interval, expr.args))
  if expr.is_Mul:
    total = iv.mpf(1)
    for arg in expr.args:
      total *= interval(arg)
    return total
  if expr.is_Pow:
    base, expo = expr.args
    if expo.is_Integer:
      return interval(base) ** int(expo)
    if expo.is_Rational and expo.q == 2:
      return iv.sqrt(interval(base)) ** int(expo.p)
  funcs = {s.sin: iv.sin, s.cos: iv.cos, s.exp: iv.exp, s.log: iv.ln, s.Abs: abs}
  if expr.func in funcs:
    return funcs[expr.func](interval(expr.args[0]))
  raise Unsupported("오차 구간을 구성할 수 없습니다.")


def decimal_endpoint(mpf):
  sign, mantissa, exponent, bits = mpf
  if bits < 0 or abs(exponent) > 50000:
    raise OverflowError
  with localcontext() as ctx:
    ctx.prec = max(1, int(bits) + abs(int(exponent)) + 5)
    return Decimal((-1 if sign else 1) * int(mantissa)) * Decimal(2) ** int(exponent)


def rounded(x, digits):
  with localcontext() as ctx:
    ctx.prec = digits
    ctx.rounding = ROUND_HALF_EVEN
    return str(+x)


def numeric(expr, digits, approx):
  if expr.free_symbols or expr.is_real is False or expr.is_Matrix:
    raise Unsupported("기호에 값을 대입한 뒤 실수 하나를 평가하세요.")
  value = None
  certified = False
  if expr.is_Rational:
    with localcontext() as ctx:
      ctx.prec = digits
      ctx.rounding = ROUND_HALF_EVEN
      value = str(Decimal(int(expr.p)) / Decimal(int(expr.q)))
      certified = True
  else:
    old = mp.iv.dps
    try:
      for guard in (12, 48, 160, 512):
        mp.iv.dps = digits + guard
        endpoints = interval(expr)._mpi_
        lo, hi = [rounded(decimal_endpoint(p), digits) for p in endpoints]
        if Decimal(lo) == Decimal(hi):
          value = lo
          certified = True
          break
    except (Unsupported, ArithmeticError, ValueError):
      pass
    finally:
      mp.iv.dps = old
    if value is None:
      value = rounded(Decimal(str(expr.evalf(digits + 32, strict=True))), digits)
  return {"decimal": value, "digits": digits, "guaranteed": certified and not approx}
