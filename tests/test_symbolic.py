import sympy as s

from engine.core import (
  Held,
  Reader,
  capture_free_subs,
  has_held,
  has_inert,
  source,
  symbol,
)
from engine.main import calculate


def node(op, *args, value=""):
  return {"op": op, "args": list(args), "value": value}


def sym(name):
  return node("sym", value=name)


def num(v):
  return node("num", value=str(v))


def base_req(op, expr, **extra):
  return {
    "es": [expr],
    "op": op,
    "vars": [],
    "inherited": [],
    "assume": [],
    "bindings": [],
    "declarations": [],
    "options": {},
    **extra,
  }


def test_log_likelihood_sum_derivative_preserves_sum_and_domain():
  # L(theta) = sum_{i=1}^n ln(f(x_i, theta))
  f_call = node("invoke", sym("x_i"), sym("theta"), value="f")
  log_f = node("ln", f_call)
  expr = node("sum", log_f, sym("i"), num(1), sym("n"))

  res = calculate(base_req("diff", expr, vars=["theta"], order=1))
  row = res["rows"][0]
  assert res["title"] == "도함수"
  assert row["status"] == "expression"
  assert r"\sum_{i=1}^{n}" in row["answer"]
  assert r"\frac{\partial}{\partial \theta}" in row["answer"]
  assert any(
    c["origin"] == "domain" and r"f(x_i,\theta)>0" in c["source"] for c in row["conditions"]
  )
  assert row["values"]
  roundtrip_src = row["values"][0]["source"]
  assert r"\sum_{i=1}^{n}" in roundtrip_src
  assert r"\operatorname{Diff}(f(x_i,\theta),\theta)" in roundtrip_src


def test_indexed_sum_evaluates_elementwise_not_constant_multiple():
  expr = node("sum", sym("x_i"), sym("i"), num(1), num(3))
  exact_res = calculate(base_req("exact", expr))
  assert exact_res["rows"][0]["label"] == "기호 식"
  assert r"\sum_{i=1}^{3}" in exact_res["rows"][0]["answer"]

  eval_res = calculate(base_req("evaluate", expr))
  assert eval_res["title"] == "평가 완료"
  assert eval_res["rows"][0]["values"][0]["source"] == "(x_1+x_2+x_3)"


def test_capture_avoiding_substitution_alpha_renames_bound_index():
  i = s.Symbol("i", integer=True)
  n = symbol("n")
  a = symbol("a")
  outer_i = symbol("i")

  expr = s.Sum(i + a, (i, 1, n))
  subbed = capture_free_subs(expr, {a: outer_i})
  assert isinstance(subbed, s.Sum)
  new_idx = subbed.limits[0][0]
  assert new_idx != i
  # Free occurrence of `a` became outer `i`, bound index became fresh `i_1`.
  assert subbed.function == new_idx + outer_i
  # Verify numerically for n=3 and outer i=10: sum_{k=1}^3 (k + 10) = 36, NOT 2*(1+2+3)=12.
  assert subbed.subs({n: 3, outer_i: 10}).doit() == 36

  # Free occurrence in upper bound is substituted; bound index inside body is untouched.
  expr_bound = s.Sum(i + a, (i, 1, outer_i + n))
  subbed_bound = capture_free_subs(expr_bound, {outer_i: s.Integer(2)})
  assert subbed_bound.limits[0][2] == n + 2
  assert subbed_bound.subs({n: 1, a: 0}).doit() == 6

  # End-to-end substitute via calculate():
  ast = node("sum", node("+", sym("i"), sym("a")), sym("i"), num(1), sym("n"))
  eq = node("=", sym("a"), sym("i"))
  res = calculate(base_req("substitute", ast, bindings=[eq]))
  assert res["title"] == "대입 결과"
  assert "변수 포획" in "".join(res["proof"])
  assert "i_1" in res["rows"][0]["values"][0]["source"]


def test_hold_distinguished_from_engine_unevaluated():
  held_ast = node("hold", node("+", num(2), num(3)))
  exact_res = calculate(base_req("exact", held_ast))
  assert exact_res["rows"][0]["label"] == "보류됨"
  assert r"\operatorname{Hold}" in exact_res["rows"][0]["answer"]

  eval_res = calculate(base_req("evaluate", held_ast))
  assert eval_res["title"] == "평가 완료"
  assert eval_res["rows"][0]["answer"] == "5"

  # User-held expression is not prematurely differentiated.
  diff_res = calculate(
    base_req("diff", node("hold", node("^", sym("x"), num(2))), vars=["x"], order=1)
  )
  assert diff_res["rows"][0]["label"] == "보류됨"

  # Engine-unevaluated integral stays marked as unevaluated in evaluate.
  unsolvable = node("int", node("invoke", sym("x"), value="g"), sym("x"))
  un_res = calculate(base_req("evaluate", unsolvable))
  assert "미평가" in un_res["title"]
  assert un_res["rows"][0]["label"] == "미평가 기호 식"

  # Direct helper checks
  assert has_held(Held(s.Integer(2)))
  assert has_inert(s.Sum(symbol("k"), (s.Symbol("k", integer=True), 1, symbol("n"))))
  assert not has_held(s.Sum(symbol("k"), (s.Symbol("k", integer=True), 1, symbol("n"))))


def test_piecewise_and_inert_round_trip():
  reader = Reader()
  pw = reader.read(
    node(
      "piecewise",
      sym("x"),
      node(">=", sym("x"), num(0)),
      node("neg", sym("x")),
    )
  )
  assert isinstance(pw, s.Piecewise)
  assert source(pw) == r"\operatorname{piecewise}(x,x>=0,(-1*x))" or "piecewise" in source(pw)

  prod = reader.read(node("prod", sym("x_k"), sym("k"), num(1), sym("n")))
  assert isinstance(prod, s.Product)
  assert source(prod) == r"\prod_{k=1}^{n}(x_k)"

  integ = reader.read(node("int", node("^", sym("x"), num(2)), sym("x"), num(0), sym("a")))
  assert isinstance(integ, s.Integral)
  assert source(integ) == r"\operatorname{Int}((x)^(2),x,0,a)"

  lim = reader.read(node("limit", node("/", num(1), sym("x")), sym("x"), num(0), num(1)))
  assert isinstance(lim, s.Limit)
  assert source(lim) == r"\operatorname{Limit}((x)^(-1),x,0,1)"

  f_sym = s.Function("f", real=True)
  x = symbol("x")
  sub_expr = s.Subs(s.Derivative(f_sym(x), x), x, num_val := s.Integer(2))
  assert source(sub_expr) == r"\operatorname{Subs}(\operatorname{Diff}(f(x),x),x,2)"
  assert num_val == 2
