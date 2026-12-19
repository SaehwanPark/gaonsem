import itertools
import math

import sympy as s

from .core import OddPower, Reader, Unsupported, latex, result, row, substitute, symbol


def evaluator(expr, x):
  if isinstance(x, tuple) and expr in x:
    index = x.index(expr)
    return lambda pair: pair[index]
  if expr == x:
    return lambda t: t
  if not expr.free_symbols:
    val = float(expr)
    return lambda t: val
  children = [evaluator(arg, x) for arg in expr.args]
  if expr.is_Add:
    return lambda t: sum(fn(t) for fn in children)
  if expr.is_Mul:
    return lambda t: math.prod(fn(t) for fn in children)
  if isinstance(expr, OddPower):

    def real_power(t):
      value = children[0](t)
      sign = -1 if value < 0 and expr.args[1].p % 2 else 1
      return sign * math.pow(abs(value), children[1](t))

    return real_power
  if expr.is_Pow:
    return lambda t: math.pow(children[0](t), children[1](t))
  fn = {
    s.Abs: abs,
    s.log: math.log,
    s.sin: math.sin,
    s.cos: math.cos,
    s.tan: math.tan,
    s.asin: math.asin,
    s.acos: math.acos,
    s.atan: math.atan,
    s.sinh: math.sinh,
    s.cosh: math.cosh,
    s.tanh: math.tanh,
    s.exp: math.exp,
  }.get(expr.func)
  if fn:
    return lambda t: fn(children[0](t))
  raise Unsupported("이 함수는 그래프 표본을 계산할 수 없습니다.")


def safe(fn, t):
  try:
    val = fn(t)
    if math.isfinite(val):
      return val
  except (ValueError, ArithmeticError, TypeError):
    pass
  return None


def segments(domain):
  if isinstance(domain, s.Union):
    return list(domain.args)
  if domain is s.EmptySet:
    return []
  return [domain]


def graph(expr, x, guards, settings):
  mapping = {symbol(k): s.Rational(str(v)) for k, v in settings["values"].items()}
  expr = substitute(expr, mapping)
  left, right = (s.Rational(str(t)) for t in settings["x"])
  first, last = float(left), float(right)
  domain = s.Interval(left, right)
  uncertain = False
  holes = []
  breaks = []
  try:
    domain = domain.intersect(s.calculus.util.continuous_domain(expr, x, domain))
    for _, condition in guards:
      test = substitute(condition, mapping)
      if test is s.false:
        domain = s.EmptySet
      elif isinstance(test, s.Unequality) and test.has(s.cos, s.sin):
        excluded = s.solveset(test.lhs - test.rhs, x, domain=s.Interval(left, right))
        if not isinstance(excluded, s.FiniteSet) and excluded is not s.EmptySet:
          raise Unsupported("극점을 분리할 수 없습니다. 구간을 줄이세요.")
        domain = domain - excluded
      elif test is not s.true:
        domain = domain.intersect(test.as_set())
  except (NotImplementedError, ValueError, TypeError):
    uncertain = True
  intervals = []
  if not uncertain:
    for part in segments(domain):
      if not isinstance(part, s.Interval):
        uncertain = True
        continue
      intervals.append((float(part.start), float(part.end), part.left_open, part.right_open))
      for p, opened in [(part.start, part.left_open), (part.end, part.right_open)]:
        if not opened or float(p) in breaks:
          continue
        breaks.append(float(p))
        try:
          limit = s.limit(expr, x, p, dir="+-")
          if limit.is_real and limit.is_finite and math.isfinite(float(limit)):
            holes.append([float(p), float(limit)])
        except (ValueError, NotImplementedError, TypeError):
          pass
  fn = evaluator(expr, x)
  points = []
  for raw_x, raw_y in settings["points"]:
    coordinate = s.Rational(str(raw_x))
    inside = all(substitute(test, {**mapping, x: coordinate}) is s.true for _, test in guards)
    t, y = float(coordinate), float(s.Rational(str(raw_y)))
    points.append([t, y, safe(fn, t) if inside and not uncertain else None])

  def sample(f):
    parts = []
    for l, r, open_l, open_r in intervals:
      n = max(8, round(360 * (r - l) / (last - first)))
      ts = [l + (r - l) * i / n for i in range(int(bool(open_l)), n + 1 - int(bool(open_r)))]
      parts.append([(t, safe(f, t)) for t in ts])
    return parts

  samples = sample(fn)
  if settings["y"]:
    bottom, top = settings["y"]
  else:
    ys = sorted(y for curve in samples for _, y in curve if y is not None)
    trim = len(ys) // 50 if breaks else 0
    ys = ys[trim : len(ys) - trim] + [y for _, y, _ in points] + [y for _, y in holes]
    if not ys:
      ys = [-1, 1]
    low, high = min(ys), max(ys)
    margin = (high - low) * 0.12 or 1
    bottom, top = low - margin, high + margin
  if not math.isfinite(top - bottom) or top <= bottom:
    raise Unsupported("세로축 범위를 직접 지정하세요.")

  def paths(f, curves):
    nonlocal uncertain
    out = []

    def px(p):
      t, y = p
      return f"{720 * (t - first) / (last - first):.2f},{max(-900, min(1200, 300 * (top - y) / (top - bottom))):.2f}"

    def refine(p, q, n=0):
      nonlocal uncertain
      if p[1] is None or q[1] is None:
        uncertain = True
        return ""
      mid = (p[0] + q[0]) / 2
      y = safe(f, mid)
      if y is None:
        uncertain = True
        return "M" + px(q)
      if abs(y - (p[1] + q[1]) / 2) > (top - bottom) / 180:
        if n >= 6:
          uncertain = True
          return "M" + px(q)
        return refine(p, (mid, y), n + 1) + refine((mid, y), q, n + 1)
      return "L" + px(q)

    for curve in curves:
      chunk = ""
      for p, q in itertools.pairwise(curve):
        if p[1] is None or q[1] is None:
          uncertain = True
          if chunk:
            out.append(chunk)
          chunk = ""
          continue
        if not chunk:
          chunk = "M" + px(p)
        chunk += refine(p, q)
        if len(chunk) > 12000:
          out.append(chunk)
          chunk = ""
      if chunk:
        out.append(chunk)
    return out

  drawn = paths(fn, samples)
  original = []
  if settings["original"]:
    raw = Reader().read(settings["original"])
    if s.simplify(substitute(raw, mapping) - expr) != 0:
      raise Unsupported("원식과 연결된 답을 확인하세요.")
    other = evaluator(substitute(raw, mapping), x)
    original = paths(other, sample(other))
  return result(
    "그래프",
    [row(latex(expr), guards=guards)],
    ["실수 정의역을 구간으로 나누고 중간점에서 다시 표본화했습니다."],
    "plot",
    graph={
      "x": [first, last],
      "y": [bottom, top],
      "paths": drawn,
      "original": original,
      "holes": holes,
      "breaks": breaks,
      "points": points,
      "uncertain": uncertain,
    },
  )
