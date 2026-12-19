import sympy as s

from .core import Reader, Unsupported, checked, substitute
from .demand import demand
from .extrema import extrema, infeasible, undecided
from .multi import multivariate
from .plot import graph
from .projected import numerical_optimum
from .ridge import ridge


def optimize(data, ctx, f, variables, guards):
  minimum = data["op"] == "minimize"
  if set(variables).intersection(ctx.given):
    raise Unsupported("결정변수의 지정값을 비우세요.")
  constraints = Reader(ctx.table)
  tests = [constraints.read(e) for e in data["tests"]]
  if any(x.is_Matrix for x in variables):
    if len(variables) == 1 and minimum and not tests:
      return ridge(data["es"][0], variables[0], ctx, guards)
    return undecided(["벡터 변수에서는 별도 제약이 없는 최소제곱과 릿지를 지원합니다."])
  if f.is_Matrix:
    raise Unsupported("스칼라 목적식을 입력하세요.")
  base = checked(guards + constraints.guards, ctx.given)
  if isinstance(base, dict):
    return base
  f = ctx.at(f)
  tests = [substitute(t, ctx.given) for t in tests] + [t for _, t in base[0]]
  if s.false in tests:
    return infeasible(["항상 거짓인 제약입니다."])
  if data.get("options", {}).get("algorithm") == "수치":
    return numerical_optimum(f, variables, tests, minimum, data["options"])
  if len(variables) > 1:
    if not minimum:
      utility = demand(f, variables, tests)
      if utility is not None:
        return utility
    return multivariate(f, variables, tests, minimum)
  x = variables[0]
  res = extrema(f, x, tests, minimum)
  first = res["rows"][0]
  if first["status"] not in ("optimal", "limit"):
    return res
  try:
    g = graph(f, x, [("branch", t) for t in tests], data["plot"])["graph"]
    g["optima"] = []
    for v in first["values"]:
      # Optimization choices carry exact strings. Read only rational coordinates for the preview.
      try:
        point = s.Rational(v["source"].strip("()"))
      except (ValueError, TypeError):
        continue
      if g["x"][0] <= point <= g["x"][1]:
        g["optima"].append([float(point), float(f.subs(x, point))])
    res["graph"] = g
  except (ValueError, TypeError, ArithmeticError, NotImplementedError, Unsupported):
    res["proof"].append("그래프 연결 미확인 · 정확한 판정은 위와 같습니다.")
  return res
