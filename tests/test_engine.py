from decimal import Decimal, localcontext

import sympy as s

from engine.core import Reader, symbol
from engine.main import differentiate
from engine.numeric import numeric
from engine.plot import graph
from engine.solve import Solver

x, y, a, b = map(symbol, "xyab")


def test_precision():
  with localcontext() as ctx:
    ctx.prec = 50
    reference = str(Decimal(2).sqrt())
  assert numeric(s.sqrt(2), 50, False)["decimal"] == reference
  assert numeric(s.sqrt(2) - s.Rational(99, 70), 10, False)["decimal"] == "-0.00007215191262"
  for n, expected in [(125, "1.2"), (135, "1.4"), (-125, "-1.2")]:
    assert numeric(s.Rational(n, 100), 2, False)["decimal"] == expected
  assert not numeric(s.Rational(1, 3), 6, True)["guaranteed"]


def test_exact_arithmetic():
  read = Reader().read

  def num(n):
    return {"op": "num", "value": str(n), "args": []}

  def binary(op, l, r):
    return {"op": op, "args": [l, r], "value": ""}

  assert (
    read(binary("+", binary("^", num(2), num(100)), num(1))) == 1267650600228229401496703205377
  )
  assert read(binary("+", num("0.1"), num("0.2"))) == s.Rational(3, 10)


def test_solving():
  result = Solver([a * x - b], [x], []).run()
  assert [r["label"] for r in result["rows"]] == ["해", "모든 실수", "해 없음"]
  assert result["rows"][0]["conditions"][0]["source"] == "a!=0"
  assert result["rows"][1]["values"] == []
  assert len(Solver([a * x * x - b], [x], []).run()["rows"]) == 5
  assert len(Solver([x + y - 2, x + a * y - b], [x, y], []).run()["rows"]) == 3
  assert Solver([x**2 + 1], [x], []).run()["rows"][0]["label"] == "해 없음"
  fake = Solver([(x * x - 1) / (x - 1) - 2], [x], [("domain", s.Ne(x, 1))]).run()
  assert fake["rows"][0]["label"] == "해 없음"
  assert "제외" in "".join(fake["proof"])
  partial = Solver([s.sin(x) - x / 2], [x], []).run()
  assert partial["rows"][0]["status"] == "partial"
  assert "미해결" in "".join(partial["proof"])
  free = Solver([x + y - symbol("t")], [x, y], []).run()
  assert "t_{1}" in free["rows"][0]["answer"]


def test_graph_and_exclusions():
  options = {"x": [-2, 2], "y": [], "points": [[1, 1]], "values": {}, "original": None}
  g = graph(1 / x, x, [("domain", s.Ne(x, 0))], options)["graph"]
  assert g["breaks"] == [0] and len(g["paths"]) == 2
  assert g["points"] == [[1, 1, 1]] and not g["holes"]
  hole = graph(x + 1, x, [("domain", s.Ne(x, 1))], options)["graph"]
  assert hole["holes"] == [[1, 2]]
  assert hole["points"] == [[1, 1, None]]


def test_fractional_exclusion_and_parameter():
  options = {
    "x": ["0", "1"],
    "y": [],
    "points": [["1/3", "1.00"], ["1/2", "0.2"]],
    "values": {"a": "1/3"},
    "original": None,
  }
  answer = graph(a * x, x, [("domain", s.Ne(x, a))], options)
  assert answer["rows"][0]["answer"] == r"\frac{x}{3}"
  assert answer["graph"]["holes"] == [[1 / 3, 1 / 9]]
  assert answer["graph"]["points"] == [[1 / 3, 1, None], [0.5, 0.2, 1 / 6]]


def test_abs_derivative():
  result = differentiate(s.Abs(x), x, 1, [], [])
  assert [r["answer"] for r in result["rows"]] == ["-1", "1", ""]
  assert result["rows"][-1]["status"] == "undefined"


def test_quadratic_discriminant_branches():
  c = symbol("c")
  solved = Solver([a * x * x + b * x + c], [x], []).run()
  assert solved["title"] == "모든 경우 확인"
  assert [len(r["values"]) for r in solved["rows"]] == [2, 1, 0, 1, 0, 0]
  simple = Solver([a * x * x - b], [x], []).run()
  assert [t["source"] for t in simple["rows"][1]["conditions"]] == ["a!=0", "b=0"]


def test_constants_and_variables():
  from engine.core import source

  read = Reader().read
  pi, e = (read({"op": "const", "value": v, "args": []}) for v in ("pi", "e"))
  assert s.sin(pi) == 0 and s.log(e) == 1
  assert (pi + e).free_symbols == set()
  assert source(symbol("pi")) == r"\varpi"
  assert source(pi) == r"\pi"
  assert source(e) == r"\mathrm{e}"
  assert numeric(pi, 30, False) == {
    "decimal": "3.14159265358979323846264338328",
    "digits": 30,
    "guaranteed": True,
  }
  assert not numeric(e, 30, True)["guaranteed"]


def test_polynomial_tuples_free_family_and_exclusions():
  solved = Solver([x * x + y * y - 1, x - y], [x, y], []).run()
  assert len(solved["rows"]) == 2
  assert all(r["status"] == "complete" and len(r["values"]) == 2 for r in solved["rows"])
  family = Solver([x * y, x], [x, y], []).run()
  assert family["rows"][0]["label"] == "자유변수"
  restricted = Solver(
    [(x * x - 1) / (x - 1), y * y - 1], [x, y], [("domain", s.Ne(x, 1))]
  ).run()
  assert len(restricted["rows"]) == 2
  assert all(r["values"][0]["source"] == "-1" for r in restricted["rows"])
  assert Solver([x * y - a, x - y], [x, y], []).run()["rows"][0]["status"] == "unresolved"
