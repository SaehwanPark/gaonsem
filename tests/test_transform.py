import sympy as s

from engine.core import symbol
from engine.main import calculate


def node(op, *args, value=""):
  return {"op": op, "args": list(args), "value": value}


def sym(name):
  return node("sym", value=name)


def num(v):
  return node("num", value=str(v))


def req(op, expr, **extra):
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


def test_collect_and_coeff():
  # ax^2 + bx^2 + cx + d -> (a+b)x^2 + cx + d
  x = sym("x")
  x2 = node("^", x, num(2))
  poly = node(
    "+",
    node("+", node("*", sym("a"), x2), node("*", sym("b"), x2)),
    node("+", node("*", sym("c"), x), sym("d")),
  )
  collected = calculate(
    req("transform", poly, options={"method": "정리(collect)", "target": x})
  )
  assert collected["title"] == "정리(collect) 결과"
  expected = (
    (symbol("a") + symbol("b")) * symbol("x") ** 2 + symbol("c") * symbol("x") + symbol("d")
  )
  assert r"\left(a + b\right)" in collected["rows"][0]["answer"]
  assert "x^{2}" in collected["rows"][0]["answer"]
  assert s.simplify(s.collect(expected, symbol("x")) - expected) == 0

  coeff = calculate(
    req(
      "transform",
      poly,
      options={"method": "계수 추출(coeff)", "target": x, "power": num(2)},
    )
  )
  assert coeff["rows"][0]["answer"] == "a + b"


def test_cancel_apart_numer_denom_preserve_domain():
  x = sym("x")
  # (x^2 - 1)/(x - 1) -> x + 1, keeping x != 1
  expr = node(
    "/",
    node("-", node("^", x, num(2)), num(1)),
    node("-", x, num(1)),
  )
  cancelled = calculate(req("transform", expr, options={"method": "약분(cancel)"}))
  row = cancelled["rows"][0]
  assert row["answer"] == "x + 1"
  assert any(c["origin"] == "domain" and c["source"] == "x!=1" for c in row["conditions"])

  # 1/(x*(x+1)) -> 1/x - 1/(x+1), keeping denominator guards
  pf_expr = node("/", num(1), node("*", x, node("+", x, num(1))))
  apart_res = calculate(
    req("transform", pf_expr, options={"method": "부분분수(apart)", "target": x})
  )
  assert r"\frac{1}{x}" in apart_res["rows"][0]["answer"]
  assert apart_res["rows"][0]["conditions"]

  numer_res = calculate(req("transform", expr, options={"method": "분자(numer)"}))
  assert numer_res["rows"][0]["answer"] == "x^{2} - 1"
  assert any(c["source"] == "x!=1" for c in numer_res["rows"][0]["conditions"])

  denom_res = calculate(req("transform", expr, options={"method": "분모(denom)"}))
  assert denom_res["rows"][0]["answer"] == "x - 1"


def test_sqrt_x_squared_soundness_and_equivalence():
  x = sym("x")
  sqrt_x2 = node("sqrt", node("^", x, num(2)))

  # Without x >= 0, sqrt(x^2) MUST stay |x|, never x.
  exact = calculate(req("exact", sqrt_x2))
  assert exact["rows"][0]["answer"] == r"\left|{x}\right|"

  # Verify sqrt(x^2) = x is NONEQUIVALENT for general real x (counterexample x < 0).
  neq = calculate(req("verify", node("=", sqrt_x2, x)))
  assert neq["title"] == "비동치"
  assert neq["rows"][0]["status"] == "complete"
  assert "반례" in neq["rows"][0]["label"]

  # Under x >= 0, sqrt(x^2) = x IS equivalent.
  eq = calculate(req("verify", node("=", sqrt_x2, x), assume=[node(">=", x, num(0))]))
  assert eq["title"] == "동치"
  assert eq["rows"][0]["status"] == "complete"

  # Rational simplification equivalence keeps x != 1 condition.
  rat = node("/", node("-", node("^", x, num(2)), num(1)), node("-", x, num(1)))
  rat_eq = calculate(req("verify", node("=", rat, node("+", x, num(1)))))
  assert rat_eq["title"] == "동치"
  assert any(
    c["origin"] == "domain" and c["source"] == "x!=1" for c in rat_eq["rows"][0]["conditions"]
  )


def test_subexpression_path_transform_and_replace():
  # (x+1)^2 + (x+2)^2 -> expand ONLY left branch (path "0")
  x = sym("x")
  left = node("^", node("+", x, num(1)), num(2))
  right = node("^", node("+", x, num(2)), num(2))
  expr = node("+", left, right)
  res = calculate(
    req(
      "transform",
      expr,
      options={"method": "대수 전개(expand)", "path": "0"},
    )
  )
  assert res["title"] == "대수 전개(expand) 결과"
  assert "경로 0" in "".join(res["proof"])
  # Replace path "1" with y
  rep = calculate(
    req(
      "transform",
      expr,
      options={"method": "부분식 치환(replace)", "path": "1", "replacement": sym("y")},
    )
  )
  assert rep["rows"][0]["values"][0]["source"] in (
    "(y+((1+x))^(2))",
    "(y+((x+1))^(2))",
    "(y+(x+1)^(2))",
  )


def test_trig_and_log_rewrites_and_undecided_verify():
  x = sym("x")
  # sin(x)^2 + cos(x)^2 -> 1
  pyth = node(
    "+",
    node("^", node("sin", x), num(2)),
    node("^", node("cos", x), num(2)),
  )
  res = calculate(req("transform", pyth, options={"method": "삼각 정리(trigsimp)"}))
  assert res["rows"][0]["answer"] == "1"

  # logcombine without positivity guard must not force-combine arbitrary signs.
  y = sym("y")
  logsum = node("+", node("ln", x), node("ln", y))
  lc = calculate(req("transform", logsum, options={"method": "로그 결합(logcombine)"}))
  assert r"\ln{\left(x y \right)}" in lc["rows"][0]["answer"]
  assert len(lc["rows"][0]["conditions"]) >= 2

  # Verify with undefined function does NOT falsely claim non-equivalence.
  f_x = node("invoke", x, value="f")
  g_x = node("invoke", x, value="g")
  und = calculate(req("verify", node("=", f_x, g_x)))
  assert und["title"] == "판정 불가"
  assert und["rows"][0]["status"] == "unresolved"
