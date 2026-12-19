"""Declared dependent functions and derivatives, with residual checks."""

import sympy as s

from .core import Reader, Unsupported, inline, latex, result, row, symbol, values


class DifferentialReader(Reader):
  def __init__(self, context):
    super().__init__()
    self.t = symbol(context["time"])
    self.functions = {name: s.Function(name)(self.t) for name in context["states"]}

  def read(self, node):
    if node["op"] in ("call", "prime"):
      call, order = (node, 0) if node["op"] == "call" else (node["args"][0], int(node["value"]))
      if super().read(call["args"][0]) != self.t:
        raise Unsupported("방정식에는 선언한 독립변수를 사용하세요.")
      return self.functions[call["value"]].diff(self.t, order)
    return super().read(node)

  def equation(self, node):
    left, right = node["args"]
    return self.read(left) - self.read(right)


def boundary(node, reader):
  from .limits import endpoint

  lhs, rhs = node["args"]
  if lhs["op"] == "prime":
    call = lhs["args"][0]
    order = int(lhs["value"])
  else:
    call, order = lhs, 0
  if call["op"] != "call" or order > 1:
    raise Unsupported("조건을 y(0)=1 또는 y′(0)=0처럼 입력하세요.")
  return call["value"], order, endpoint(call["args"][0]), endpoint(rhs)


def solve_ode(data):
  reader = DifferentialReader(data["context"])
  t = reader.t
  y = next(iter(reader.functions.values()))
  equation = reader.equation(data["es"][0])
  order = s.ode_order(equation, y)
  if order not in (1, 2) or equation.free_symbols - {t}:
    raise Unsupported("수치 계수의 1·2차 방정식을 입력하세요.")
  if reader.guards or data["assume"] or data["inherited"]:
    raise Unsupported("추가 정의역 조건이 필요한 방정식은 구간 검증이 필요합니다.")
  conditions = [boundary(node, reader) for node in data["boundary"]]
  general = s.dsolve(equation, y)
  if not isinstance(general, s.Equality) or general.lhs != y:
    return result("명시해 미확인", [row("", "암시적 해 또는 여러 가지", status="unresolved")])
  constants = sorted(general.rhs.free_symbols - {t}, key=str)
  formula = general.rhs.xreplace(
    {c: symbol("C_" + str(i + 1)) for i, c in enumerate(constants)}
  )
  constants = sorted(formula.free_symbols - {t}, key=str)
  proof = ["일반해 " + inline(s.Eq(y, formula))]
  residuals = [formula.diff(t, k).subs(t, a) - b for _, k, a, b in conditions]
  answers = [formula]
  if residuals and all(
    eq.is_polynomial(*constants) and s.Poly(eq, *constants).total_degree() <= 1
    for eq in residuals
  ):
    solved = s.linsolve(residuals, constants)
    if solved is s.EmptySet:
      return result(
        "조건 모순", [row(r"\varnothing", "일반해와 양립하지 않음", status="complete")], proof
      )
    answers = [formula.xreplace(dict(zip(constants, next(iter(solved)), strict=True)))]
  elif residuals:
    answers = [formula.subs(solution) for solution in s.solve(residuals, constants, dict=True)]
  if order == 1:
    constant = s.Dummy(real=True)
    steady = equation.subs(y, constant).doit()
    if steady.free_symbols <= {constant}:
      equilibria = s.solveset(steady, constant, domain=s.Reals)
      proof.append("상수 평형해 후보 " + inline(equilibria))
      if isinstance(equilibria, s.FiniteSet):
        for value in equilibria:
          if not any(s.simplify(v - value) == 0 for v in answers) and (
            conditions or not s.solve(formula - value, constants, dict=True)
          ):
            answers.append(value)
  rows = []
  for answer in answers:
    answer = s.simplify(answer)
    if any(s.simplify(answer.diff(t, k).subs(t, a) - b) != 0 for _, k, a, b in conditions):
      continue
    if s.simplify(equation.subs(y, answer).doit()) != 0 or answer.has(s.I, s.zoo, s.nan):
      continue
    den = s.denom(s.together(answer))
    guards = [("domain", s.Ne(den, 0))] if den.free_symbols else []
    label = "상수가 남는 해" if answer.free_symbols - {t} else "검산한 해"
    rows.append(row(latex(y) + "=" + latex(answer), label, guards, values(("", answer))))
  if not rows:
    return result("미해결", [row("", "잔차 미확인", status="unresolved")], proof)
  proof.append(
    "원식과 입력한 조건 " + str(len(conditions)) + "개에 대입한 잔차가 모두 0입니다."
  )
  return result("일반해" if not conditions else "조건을 적용한 해", rows, proof)
