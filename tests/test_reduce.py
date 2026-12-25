from engine.main import calculate


def node(op, *args, value=""):
  return {"op": op, "args": list(args), "value": value}


def sym(name):
  return node("sym", value=name)


def num(v):
  return node("num", value=str(v))


def req(op, es, vars_, **extra):
  return {
    "es": es,
    "op": op,
    "vars": vars_,
    "inherited": [],
    "assume": [],
    "bindings": [],
    "declarations": [],
    "options": {},
    **extra,
  }


def test_quadratic_exists_discriminant_condition():
  # exists x in R: x^2 + a*x + b = 0  <=>  a^2 - 4b >= 0
  x, a, b = sym("x"), sym("a"), sym("b")
  poly = node("+", node("+", node("^", x, num(2)), node("*", a, x)), b)
  res = calculate(req("reduce", [node("=", poly, num(0))], ["x"], options={"quantifier": "∃"}))
  assert res["title"] == "매개변수 조건 도출"
  assert len(res["rows"]) == 1
  cond = res["rows"][0]["conditions"][0]
  assert cond["source"] in ("a^(2)-4*b>=0", "(a)^(2)+(-4*b)>=0") or "4" in cond["source"]
  assert "a^{2} - 4 b" in res["rows"][0]["answer"]
  assert r"\geq 0" in res["rows"][0]["answer"]


def test_general_quadratic_degenerate_leading_coefficient():
  # exists x in R: a*x^2 + b*x + c = 0 must include a = 0 branches
  x, a, b, c = sym("x"), sym("a"), sym("b"), sym("c")
  poly = node(
    "+",
    node("+", node("*", a, node("^", x, num(2))), node("*", b, x)),
    c,
  )
  res = calculate(req("reduce", [node("=", poly, num(0))], ["x"], options={"quantifier": "∃"}))
  assert res["title"] == "매개변수 조건 도출"
  # 3 branches: (a!=0 & disc>=0), (a=0 & b!=0), (a=0 & b=0 & c=0)
  assert len(res["rows"]) == 3


def test_universal_quadratic_positivity():
  # forall x in R: x^2 + a*x + b >= 0  <=>  a^2 - 4b <= 0
  x, a, b = sym("x"), sym("a"), sym("b")
  poly = node("+", node("+", node("^", x, num(2)), node("*", a, x)), b)
  res = calculate(req("reduce", [node(">=", poly, num(0))], ["x"], options={"quantifier": "∀"}))
  assert res["title"] == "매개변수 조건 도출"
  assert len(res["rows"]) == 1
  assert r"\leq 0" in res["rows"][0]["answer"]


def test_cubic_returns_unresolved_honestly():
  x = sym("x")
  cubic = node("=", node("+", node("^", x, num(3)), sym("a")), num(0))
  res = calculate(req("reduce", [cubic], ["x"], options={"quantifier": "∃"}))
  assert res["rows"][0]["status"] == "unresolved"


def test_kkt_necessary_conditions_disclaimer():
  x, y = sym("x"), sym("y")
  obj = node("+", node("^", x, num(2)), node("^", y, num(2)))
  c1 = node("<=", node("+", x, y), num(1))
  res = calculate(req("kkt", [obj], ["x", "y"], tests=[c1]))
  assert res["title"] == "KKT 필요조건"
  assert res["kind"] == "optimization"
  assert any("전역 최적해를 보장하지 않습니다" in p for p in res["proof"])
  assert len(res["rows"]) == 3
