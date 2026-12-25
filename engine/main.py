import json

import sympy as s

from .bellman import bellman
from .calculus import Context, calculus, derivative_guards
from .complexes import complex_calculation
from .control import control
from .core import (
  Held,
  Reader,
  Unsupported,
  assumptions,
  checked,
  has_held,
  has_inert,
  has_unresolved_derivative,
  inline,
  invalid,
  latex,
  result,
  row,
  substitute,
  symbol,
  values,
)
from .decompose import decompose, svd_report
from .demand import statics
from .dft import spectrum
from .distributions import distribution
from .field import field_plot
from .fourier import fourier
from .heat import heat
from .inference import hypothesis
from .integrals import definite, multiple, primitive
from .ivp import ivp
from .laplace import laplace
from .likelihood import likelihood
from .limits import limits
from .matrices import basis_report, eigen_report, matrix_report
from .moments import moments
from .numeric import numeric
from .ode import solve_ode
from .optimization import optimize
from .phase import phase
from .plot import graph
from .recurrence import recurrence
from .reduce import kkt_conditions, reduce_condition
from .regions import solve_region
from .regression import regression
from .roots import roots
from .series import summation, taylor
from .solve import Solver
from .statistics import describe
from .sweep import sweep
from .transform import transform, verify_equivalence


def expression(answer, guards, proof, title="정확한 값", label=""):
  if invalid(answer):
    return result("정의되지 않음", [row("", "실수 정의역 밖입니다.", status="undefined")])
  if not label:
    if has_held(answer):
      label = "보류됨"
    elif has_inert(answer):
      label = "기호 식"
  return result(title, [row(latex(answer), label, guards, values(("", answer)))], proof)


def evaluate_expr(f, guards, proof):
  had_held = has_held(f)
  # First unwrap explicit Hold nodes, then evaluate remaining inert expressions.
  evaluated = f.replace(lambda e: isinstance(e, (Held, s.UnevaluatedExpr)), lambda e: e.args[0])
  evaluated = evaluated.doit()
  if invalid(evaluated):
    return result("정의되지 않음", [row("", "실수 정의역 밖입니다.", status="undefined")])
  if had_held:
    proof.append("사용자가 보류한 식(Hold)을 평가했습니다.")
  still_inert = has_inert(evaluated)
  if still_inert:
    title = (
      "일부 평가됨 · 미평가 잔존" if had_held or evaluated != f else "평가 미확인 · 미평가"
    )
    label = "미평가 기호 식"
    proof.append("기호 범위나 미정의 함수 등으로 인해 일부 연산이 미평가 상태로 남아 있습니다.")
  else:
    title = "평가 완료"
    label = "평가됨"
  return expression(evaluated, guards, proof, title, label=label)


def differentiate(f, x, order, guards, proof):
  if f == s.Abs(x):
    rows = []
    for sign in [-1, 1]:
      v = s.Integer(sign if order == 1 else 0)
      rows.append(row(latex(v), "도함수", guards + [("branch", sign * x > 0)], values(("", v))))
    rows.append(row("", "미분 불가능", guards + [("branch", s.Eq(x, 0))], status="undefined"))
    return result(
      "도함수", rows, ["0에서 원함수 값은 0이지만 좌우 미분계수는 −1과 1로 다릅니다."]
    )
  if has_held(f):
    df = s.Derivative(f, (x, order), evaluate=False)
    proof.append("보류된(Hold) 식은 미분 연산을 보류 상태로 유지합니다.")
    return expression(df, guards, proof, "보류된 도함수", label="보류됨")
  df = s.diff(f, x, order)
  if df.has(s.sign, s.DiracDelta) or has_unresolved_derivative(df):
    return result(
      "미분 판정 보류",
      [row(latex(df), "미분 불능점 미확인", guards, status="unresolved")],
      ["절댓값 안의 식이 0이 되는 점에서 좌우 미분계수를 확인하세요."],
    )
  guards = derivative_guards(df, [x], guards, proof)
  proof.append(inline(x) + " 이외의 독립 기호를 상수로 두고 " + str(order) + "회 미분했습니다.")
  if df.has(s.Sum, s.Product):
    proof.append("유한·기호 범위의 합·곱 기호를 유지한 채 각 항에 미분을 적용했습니다.")
  return expression(df, guards, proof, "도함수")


def calculate(data, progress=None):
  if data["op"] in ("contour", "surface"):
    return field_plot(data)
  if data["op"] == "laplace":
    return laplace(data)
  if data["op"] == "phase":
    return phase(data)
  if data["op"] == "ivp":
    return ivp(data)
  if data["op"] == "ode":
    return solve_ode(data)
  if data.get("system") == "complex":
    return complex_calculation(data)
  ctx = Context(data.get("declarations", []))
  reader = Reader(ctx.table)
  reader.guards.extend(ctx.guards)
  op = data["op"]
  transfer_axis = None
  if op == "control" and data["options"]["representation"] == "전달함수 G(s)":
    # A real symbol would discard factors such as s²+1 before pole analysis.
    if ctx.table.get("s", symbol("s")).is_Matrix:
      raise Unsupported("전달함수의 s는 스칼라 변수입니다.")
    transfer_axis = s.Symbol("s", complex=True)
    reader.table = {**reader.table, "s": transfer_axis}
  for guard in data["inherited"]:
    reader.guard(reader.read(guard["expr"]), guard["origin"])
  for test in data["assume"]:
    reader.guard(reader.read(test), "assumption")
  variables = [ctx.table.get(k, symbol(k)) for k in data["vars"]]
  if op == "root":
    equations = [
      reader.read(e["args"][0]) - reader.read(e["args"][1])
      if e["op"] == "="
      else reader.read(e)
      for e in data["es"]
    ]
    return roots(equations, variables, reader.guards, data["options"])
  if op == "inequality":
    tests = [reader.read(e) for e in data["es"]]
    return solve_region(variables, tests, reader.guards)
  if op == "reduce":
    tests = [reader.read(e) for e in data["es"]]
    return reduce_condition(tests, variables, reader.guards, data["options"])
  if op == "kkt":
    f = reader.read(data["es"][0])
    tests = [reader.read(e) for e in data.get("tests", [])]
    return kkt_conditions(f, variables, tests, reader.guards)
  if op == "sum":
    key = data["vars"][0]
    if (
      variables[0] in ctx.given
      or variables[0].is_Matrix
      or any(variables[0] in t.free_symbols for _, t in reader.guards)
    ):
      raise Unsupported("합의 인덱스에 외부 가정이나 값을 지정하지 마세요.")
    index = s.Symbol(key, integer=True)
    reader.table = {**ctx.table, key: index}
    variables = [index]
  if op == "verify":
    lhs = reader.read(data["es"][0]["args"][0])
    rhs = reader.read(data["es"][0]["args"][1])
    guards = list(reader.guards)
    checks = checked(guards, {})
    if isinstance(checks, dict):
      return checks
    return verify_equivalence(lhs, rhs, checks[0], list(reader.notes))
  if op == "implicit":
    # Implicit differentiation of F(x, y) = 0 with respect to independent var x (dependent var y).
    if len(variables) != 2:
      raise Unsupported("음함수 미분은 독립변수 x와 종속변수 y 두 개를 순서대로 선택하세요.")
    x_var, y_var = variables
    eq = data["es"][0]
    f_expr = (
      reader.read(eq["args"][0]) - reader.read(eq["args"][1])
      if eq["op"] == "="
      else reader.read(eq)
    )
    df_dx = s.diff(f_expr, x_var)
    df_dy = s.diff(f_expr, y_var)
    if df_dy == 0:
      return result(
        "음함수 미분 불가",
        [row("", "∂F/∂y가 항등적으로 0입니다.", reader.guards, status="undefined")],
        ["종속변수의 편도함수가 0이 아닌 곳에서만 dy/dx를 정의할 수 있습니다."],
      )
    dydx = s.simplify(-df_dx / df_dy)
    guards = [*reader.guards, ("domain", s.Ne(df_dy, 0))]
    checks = checked(guards, {})
    if isinstance(checks, dict):
      return checks
    proof = [
      *reader.notes,
      "음함수 정리: ∂F/∂y ≠ 0일 때 dy/dx = −(∂F/∂x)/(∂F/∂y).",
    ]
    return expression(dydx, checks[0], proof, "음함수 도함수", label=f"d{y_var}/d{x_var}")
  if op == "solve":
    equations = [reader.read(e["args"][0]) - reader.read(e["args"][1]) for e in data["es"]]
  else:
    f = reader.read(data["es"][0])
  bindings = {}
  right = Reader(ctx.table)
  for eq in data["bindings"]:
    lhs, rhs = eq["args"]
    key, value = reader.read(lhs), right.read(rhs)
    if key.is_Matrix:
      if not value.is_Matrix:
        raise Unsupported("행렬이나 열벡터를 대입하세요.")
      if key.T in ctx.symmetric and value != value.T:
        raise Unsupported("대칭 가정에 맞는 행렬을 대입하세요.")
    bindings[key] = value
  if op in (
    "exact",
    "evaluate",
    "factor",
    "simplify",
    "expand",
    "numeric",
    "solve",
    "substitute",
  ):
    if op == "solve" and set(variables).intersection(ctx.given):
      raise Unsupported("미지수의 지정값을 비우세요.")
    if set(bindings).intersection(ctx.given):
      raise Unsupported("지정값과 대입값이 중복됩니다.")
    bindings.update(ctx.given)
  checks = checked(reader.guards, bindings)
  if isinstance(checks, dict):
    return checks
  guards, proof = checks
  proof.extend(reader.notes)
  # Substitution right-hand sides live in the original environment.
  extra = checked(right.guards, {})
  if isinstance(extra, dict):
    return extra
  guards.extend(extra[0])
  if (
    op in ("gradient", "differential", "jacobian", "hessian")
    or op == "diff"
    and any(x.is_Matrix for x in variables)
  ):
    return calculus(data, reader, ctx, guards)
  if op in ("minimize", "maximize"):
    return optimize(data, ctx, f, variables, guards)
  if op == "solve" and any(x.is_Matrix for x in variables):
    raise Unsupported("방정식 풀기에서는 스칼라 미지수를 선택하세요.")
  if op == "solve":
    originals = [substitute(f, bindings) for f in equations]
    solved = Solver(originals, variables, guards).run()
    if len(originals) == 1 and len(variables) == 1:
      choices = values(("", originals[0]))
      if choices:
        solved["explore"] = {
          **row(latex(originals[0]), "좌변 − 우변", guards, choices),
          "id": "difference",
        }
    return solved
  if op == "transform":
    return transform(data["es"][0], reader, guards, data["options"], proof)
  if op not in ("diff", "plot", "substitute", "evaluate"):
    f = substitute(f, bindings)
    if not has_inert(f):
      f = f.doit()
  if op == "evaluate":
    return evaluate_expr(substitute(f, bindings), guards, proof)
  if op == "matrix":
    return matrix_report(f, guards)
  if op == "basis":
    return basis_report(f, guards)
  if op == "eigen":
    return eigen_report(f, guards)
  if op == "decompose":
    return decompose(f, guards, data["options"])
  if op == "svd":
    return svd_report(f, guards, data["options"])
  if op == "recurrence":
    return recurrence(f, guards, data["options"])
  if op == "bellman":
    return bellman(f, guards, data["options"])
  if op == "distribution":
    return distribution(f, guards, data["options"])
  if op == "moments":
    return moments(f, guards, data["options"])
  if op == "stats":
    return describe(f, guards, data.get("sample"))
  if op == "test":
    return hypothesis(f, guards, data.get("sample"), data["options"])
  if op == "ols":
    return regression(f, guards, data.get("sample"), data["options"])
  if op == "mle":
    return likelihood(f, guards, data.get("sample"), data["options"])
  if op == "fourier":
    return fourier(f, guards, data["options"])
  if op == "dft":
    return spectrum(f, guards, data.get("sample"), data["options"])
  if op == "control":
    return control(f, guards, data["options"], transfer_axis)
  if op == "heat":
    return heat(f, guards, data["options"])
  if op == "sweep":
    chosen = variables[0]
    fixed = {k: v for k, v in ctx.given.items() if k != chosen}
    checks = checked(guards, fixed)
    if isinstance(checks, dict):
      return checks
    return sweep(f.subs(fixed), chosen, checks[0], data["options"], progress)
  if op == "integrate":
    return primitive(f, variables[0], guards)
  if op == "multiple":
    return multiple(f, guards, data["options"])
  if op == "definite":
    return definite(f, variables[0], guards, data["options"])
  if op == "taylor":
    return taylor(f, variables[0], guards, data["options"])
  if op == "sum":
    return summation(f, variables[0], guards, data["options"])
  if op == "statics":
    return statics(f, variables[0], guards, data["related"])
  if op == "limit":
    return limits(f, variables[0], guards, data["options"])
  if op == "plot":
    return graph(f, variables[0], guards, data["plot"])
  if op == "numeric":
    approx = numeric(f, data["digits"], data["approx"])
    return result(
      "근삿값",
      [
        row(
          latex(f),
          "정확식" if not data["approx"] else "입력값",
          guards,
          values(("", f)),
          approximate=approx,
        )
      ],
      [
        "끝점이 같은 값으로 반올림되는지 확인했습니다. 동점에서는 짝수를 선택합니다."
        if approx["guaranteed"]
        else "입력 또는 계산의 오차 구간을 보장할 수 없습니다."
      ],
      "numeric",
    )
  if op == "substitute":
    had_inert = has_inert(f)
    f = substitute(f, bindings)
    if not had_inert:
      f = f.doit()
    proof.append("우변을 대입 전 환경에서 읽고 동시에 대입했습니다.")
    if had_inert:
      proof.append(
        "바인딩된 변수의 이름 충돌과 변수 포획을 방지하며 미평가 구조를 유지했습니다."
      )
    answer = expression(f, guards, proof, "대입 결과")
    if data.get("related"):
      more = Reader()
      details = [
        (item["label"], s.simplify(substitute(more.read(item["expr"]), bindings)))
        for item in data["related"]
      ]
      validations = checked(more.guards, bindings)
      if isinstance(validations, dict):
        return validations
      answer["rows"][0]["details"] = values(*details)
    return answer
  if guards and not has_inert(f):
    f = s.refine(f, assumptions(guards))
    for _, test in guards:
      if isinstance(test, s.GreaterThan) and test.rhs == 0 and op != "diff":
        f = f.xreplace({s.Abs(test.lhs): test.lhs})
  if op == "diff":
    if ctx.given:
      raise Unsupported("스칼라 미분 결과에서 대입을 선택하세요. 기호표 지정값은 지워 주세요.")
    return differentiate(f, variables[0], data["order"], guards, proof)
  if op == "simplify":
    num, den = s.fraction(f)
    if den.free_symbols:
      proof.append(
        "분자 인수분해 "
        + inline(s.factor(num))
        + " · 원래 분모 "
        + inline(den)
        + " ≠ 0에서만 약분했습니다."
      )
    f = s.simplify(f)
  elif op == "expand":
    f = s.expand(f)
  elif op == "factor":
    f = s.factor(f)
  return expression(
    f,
    guards,
    proof,
    {"simplify": "단순화 결과", "expand": "전개 결과", "factor": "인수분해 결과"}.get(
      op, "정확한 값"
    ),
  )


def dispatch(raw, progress=None):
  try:
    request = json.loads(raw)
    answer = calculate(request, progress)
    if request.get("approx"):
      answer["title"] = (
        "계산 결과" if answer["title"] == "정확한 값" else answer["title"]
      ) + " · 근사 입력, 정확도 미확인"
    return json.dumps({"state": "done", "result": answer}, allow_nan=False)
  except (Unsupported, NotImplementedError) as err:
    return json.dumps(
      {"state": "unsupported", "message": str(err) or "지원 범위 밖입니다. 식을 단순화하세요."}
    )
  except (ValueError, TypeError, ArithmeticError) as err:
    return json.dumps(
      {
        "state": "unsupported",
        "message": "입력의 정의역이나 크기를 확인하세요. " + str(err)[:160],
      }
    )
