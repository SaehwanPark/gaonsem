import sympy as s

from engine.core import source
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


def test_loggamma_digamma_trigamma_chain():
  a = sym("a")
  # d/da loggamma(a) = digamma(a) with a > 0
  d1 = calculate(req("diff", node("loggamma", a), vars=["a"], order=1))
  row = d1["rows"][0]
  assert row["answer"] == r"\psi\left(a\right)"
  assert row["values"][0]["source"] == "digamma(a)"
  assert any(c["origin"] == "domain" and c["source"] == "a>0" for c in row["conditions"])

  # d/da digamma(a) = trigamma(a)
  d2 = calculate(req("diff", node("digamma", a), vars=["a"], order=1))
  assert d2["rows"][0]["answer"] == r"\psi_{1}\left(a\right)"
  assert d2["rows"][0]["values"][0]["source"] == "trigamma(a)"

  # Exact evaluation: gamma(5) = 24, beta(2, 3) = 1/12
  assert calculate(req("exact", node("gamma", num(5))))["rows"][0]["answer"] == "24"
  assert (
    calculate(req("exact", node("beta", num(2), num(3))))["rows"][0]["answer"]
    == r"\frac{1}{12}"
  )
  assert source(s.beta(s.Symbol("a", real=True), s.Symbol("b", real=True))) == "beta(a,b)"


def test_erf_erfc_lambertw_and_numeric():
  x = sym("x")
  # d/dx erf(x) = 2*exp(-x^2)/sqrt(pi)
  d_erf = calculate(req("diff", node("erf", x), vars=["x"], order=1))
  assert r"\mathrm{e}" in d_erf["rows"][0]["answer"] or "e^{-" in d_erf["rows"][0]["answer"]
  assert r"\sqrt{\pi}" in d_erf["rows"][0]["answer"]

  # integrate exp(-x^2) dx gives erf(x)
  integ = calculate(
    req("integrate", node("exp", node("neg", node("^", x, num(2)))), vars=["x"])
  )
  assert r"\operatorname{erf}" in integ["rows"][0]["answer"]

  # lambertw real principal branch guard: x >= -1/e
  lw = calculate(req("exact", node("lambertw", x)))
  assert lw["rows"][0]["conditions"]
  assert "lambertw" in lw["rows"][0]["values"][0]["source"]

  # numeric evaluation of erf(1) to 15 digits
  num_res = calculate(req("numeric", node("erf", num(1)), digits=15, approx=False))
  assert num_res["rows"][0]["approximate"]["decimal"].startswith("0.8427007929497")


def test_implicit_differentiation_with_guard():
  x, y = sym("x"), sym("y")
  # x^2 + y^2 = 1 -> dy/dx = -x/y with 2y != 0
  circle = node("=", node("+", node("^", x, num(2)), node("^", y, num(2))), num(1))
  res = calculate(req("implicit", circle, vars=["x", "y"]))
  assert res["title"] == "음함수 도함수"
  assert res["rows"][0]["values"][0]["source"] in ("(-1*x*(y)^(-1))", "(-1*(y)^(-1)*x)")
  assert any("y!=0" in c["source"] for c in res["rows"][0]["conditions"])
