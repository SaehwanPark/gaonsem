"""Sampled scalar fields, sign-safe triangle contours and clipped inequality cells."""

import math

import sympy as s

from .core import Reader, Unsupported, inline, result, row, symbol
from .limits import endpoint
from .multi import multivariate
from .phase import axis_range, matrix_input
from .plot import evaluator, safe


def crossing(a, b, u, v):
  if u == 0:
    return a
  if v == 0:
    return b
  t = u / (u - v)
  return a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])


def boundary(points, samples):
  if max(samples) < 0 or min(samples) > 0 or max(samples) == min(samples):
    return []
  out = []
  for indices in ((0, 1, 2), (0, 2, 3)):
    hits = []
    for i, j in zip(indices, indices[1:] + indices[:1], strict=True):
      if samples[i] == 0:
        hits.append(points[i])
      elif (samples[i] < 0 < samples[j]) or (samples[j] < 0 < samples[i]):
        hits.append(crossing(points[i], points[j], samples[i], samples[j]))
    if len(hits) == 2 and hits[0] != hits[1]:
      out.append((*hits[0], *hits[1]))
  return out


def clip(poly, fn):
  cut = []
  for a, b in zip(poly, poly[1:] + poly[:1], strict=True):
    u, v = safe(fn, a), safe(fn, b)
    if u is None or v is None:
      return []
    if u >= 0:
      cut.append(a)
    if u < 0 < v or v < 0 < u:
      cut.append(crossing(a, b, u, v))
  return cut if len(cut) >= 3 else []


def zero_factors(expr):
  """Check zeros before a product, power or absolute value hides a sign change."""
  if expr.is_Mul:
    for term in expr.args:
      if term.free_symbols:
        yield from zero_factors(term)
  elif expr.func == s.Abs or expr.is_Pow and expr.exp.is_positive:
    yield from zero_factors(expr.args[0])
  else:
    yield expr


def domain_tests(guards):
  for _, test in guards:
    if test is s.true:
      continue
    if not getattr(test, "is_Relational", False):
      raise Unsupported("표본화할 수 없는 정의역입니다.")
    expr = test.lhs - test.rhs
    if isinstance(test, s.Unequality):
      for term in zero_factors(expr):
        yield term, "!="
    else:
      yield expr, test.rel_op


def make_grid(xs, span, n, f, levels, tests, guards, markers):
  left, right, bottom, top = span
  horizontal = [left + (right - left) * i / n for i in range(n + 1)]
  vertical = [bottom + (top - bottom) * i / n for i in range(n + 1)]
  nodes = [[(u, v) for u in horizontal] for v in vertical]

  def sample(expr):
    fn = evaluator(expr, xs)
    return [[safe(fn, p) for p in line] for line in nodes]

  height = sample(f)
  exclusions = set()
  for expr, op in dict.fromkeys(domain_tests(guards)):
    fn = sample(expr)
    tol = 0
    if op == "!=":
      scale = max((abs(v) for line in fn for v in line if v is not None), default=0)
      tol = min(1, scale) * 1e-13
      for j in range(n):
        for i in range(n):
          values = [fn[j][i], fn[j][i + 1], fn[j + 1][i], fn[j + 1][i + 1]]
          if None not in values and min(values) < 0 < max(values):
            exclusions.add(j * n + i)
    for j in range(n + 1):
      for i in range(n + 1):
        v = fn[j][i]
        if (
          v is None
          or not {
            "!=": abs(v) > tol,
            ">": v > 0,
            "<": v < 0,
            ">=": v >= 0,
            "<=": v <= 0,
            "==": v == 0,
          }[op]
        ):
          height[j][i] = None
  layers = []
  scalars = []
  constraints = []
  for test in tests:
    if not getattr(test, "is_Relational", False):
      raise Unsupported("등식이나 부등식 경계를 입력하세요.")
    if isinstance(test, s.Equality):
      kind = "equation"
      h = test.lhs - test.rhs
    else:
      kind = "open" if test.rel_op in ("<", ">", "!=") else "closed"
      if test.rel_op == "!=":
        h = test.lhs - test.rhs
      else:
        h = test.gts - test.lts
        constraints.append(evaluator(h, xs))
    relation = {"==": "=", "<=": "≤", ">=": "≥", "!=": "≠"}.get(test.rel_op, test.rel_op)
    label = f"{test.lhs} {relation} {test.rhs}".replace("**", "^")
    layers.append({"kind": kind, "label": label, "segments": []})
    scalars.append((sample(h), 0))
  for level in levels:
    layers.append({"kind": "level", "label": "높이 " + str(level), "segments": []})
    scalars.append((height, float(level)))
  shade = any(layer["kind"] in ("open", "closed") for layer in layers)
  blocked = []
  region = []
  for j in range(n):
    for i in range(n):

      def corners(grid, j=j, i=i):
        return [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]

      points = corners(nodes)
      if (
        any(None in corners(grid) for grid, _ in scalars)
        or None in corners(height)
        or j * n + i in exclusions
      ):
        blocked.append(j * n + i)
        continue
      for layer, (grid, level) in zip(layers, scalars, strict=True):
        layer["segments"].extend(boundary(points, [z - level for z in corners(grid)]))
      if shade:
        poly = points
        for fn in constraints:
          poly = clip(poly, fn)
          if not poly:
            break
        if poly:
          region.append(poly)
  return {
    "axes": list(map(str, xs)),
    "n": n,
    "range": span,
    "heights": height,
    "blocked": blocked,
    "layers": layers,
    "region": region,
    "markers": markers,
  }


def field_plot(data):
  opts = data["options"]
  xs = tuple(map(symbol, data["vars"]))
  if len(xs) != 2:
    raise Unsupported("서로 다른 두 축을 선택하세요.")
  span = axis_range(opts["bounds"])
  n = endpoint(opts["resolution"])
  if not n.is_Integer or not 8 <= n <= 80:
    raise Unsupported("축별 구간 수는 정수 8~80입니다.")
  reader = Reader()
  source = [reader.read(node) for node in data["es"]]
  tests = [v for v in source if getattr(v, "is_Relational", False)]
  functions = [v for v in source if v not in tests]
  tests.extend(reader.read(node) for node in [*data["tests"], *data["assume"]])
  for item in data["inherited"]:
    reader.guard(reader.read(item["expr"]), item["origin"])
  f = functions[0] if functions else s.S.Zero
  if (
    f.is_Matrix
    or len(functions) > 1
    or len(tests) > 8
    or any(v.free_symbols - set(xs) for v in [f, *tests])
    or any(g.free_symbols - set(xs) for _, g in reader.guards)
  ):
    raise Unsupported("두 축의 스칼라 함수 하나와 최대 8개 경계를 입력하세요.")
  levels = []
  if functions and "levels" in opts:
    value = Reader()
    v = value.read(opts["levels"])
    levels = list(v) if v.is_Matrix else [v]
    if (
      value.guards
      or len(levels) > 8
      or any(
        h.is_real is not True or h.free_symbols or not math.isfinite(float(h)) for h in levels
      )
    ):
      raise Unsupported("유한한 등고선 높이를 8개까지 입력하세요.")
  markers = []
  rows = []
  proof = [
    f"{n}×{n} 구간 · 각 격자를 삼각형으로 나누어 경계를 선형 보간합니다. 표본 사이의 작은 성분과 불연속은 놓칠 수 있습니다.",
    "점선은 열린 경계, 실선은 닫힌 경계와 등식입니다. 음영은 부등식의 공통 영역이며 회색 빗금은 연결을 보류한 격자입니다.",
  ]
  if opts.get("extremum", "없음") != "없음" and functions:
    solved = multivariate(
      f, list(xs), [*tests, *[t for _, t in reader.guards]], opts["extremum"] == "최소점"
    )
    r = solved["rows"][0]
    proof.extend(solved["proof"])
    rows.append(r)
    if r["status"] == "optimal" and len(r["values"]) == 2:
      try:
        point = [s.Rational(v["source"].strip("()")) for v in r["values"]]
        optimum = f.subs(dict(zip(xs, point, strict=True)))
        if not optimum.free_symbols and optimum.is_real:
          markers.append({"label": opts["extremum"], "at": list(map(float, point))})
          levels.append(optimum)
          proof.append("최적점에서의 높이 " + inline(optimum))
      except (ValueError, TypeError):
        proof.append("최적점의 수치 좌표를 확인하지 못했습니다.")
  if "marker" in opts:
    point = matrix_input(opts["marker"])
    if len(point) != 2:
      raise Unsupported("좌표를 [x;y]로 입력하세요.")
    markers.append({"label": "지정점", "at": list(map(float, point))})
  field = make_grid(
    xs, span, int(n), f, list(dict.fromkeys(levels)), tests, reader.guards, markers
  )
  field["hasHeight"] = bool(functions)
  rows.append(row("", f"연결 보류 {len(field['blocked'])}구간 · 표본 근사"))
  if data["op"] == "surface":
    if not functions or tests:
      raise Unsupported("두 변수의 높이 함수 하나를 입력하세요.")
    valid = [
      (z, i, j)
      for j, line in enumerate(field["heights"])
      for i, z in enumerate(line)
      if z is not None
    ]
    if not valid:
      raise Unsupported("범위 안에 실수 높이 표본이 없습니다.")
    z, i, j = min(valid)
    a, b, c, d = span
    u, v = a + i * (b - a) / int(n), c + j * (d - c) / int(n)
    field["markers"].append({"at": [u, v], "label": "표본 최저점"})
    rows.insert(0, row(f"({u:.9g}, {v:.9g}, {z:.9g})", "표본 최저점 · 근사"))
    proof.append(
      "축마다 독립적으로 정규화한 직교 투영입니다. 표본 최저점은 전체 영역의 최솟값을 보장하지 않습니다. 단면은 가까운 격자선을 사용합니다."
    )
    return result("함수 곡면과 단면", rows, proof, "plot", field=field)
  return result("등고선과 제약 영역", rows, proof, "plot", field=field)
