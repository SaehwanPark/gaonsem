import pytest
import sympy as s

from engine.core import symbol
from engine.extrema import extrema
from engine.multi import multivariate
from engine.ridge import concrete

x, y = map(symbol, "xy")


@pytest.mark.parametrize(
  ("f", "tests", "kind", "bound"),
  [
    (x, [x > 0, x < 1], "limit", "0"),
    ((x - 2) ** 2, [x > 0, x < 1], "limit", "1"),
    ((x - 2) ** 2, [x > 0, x <= 1], "optimal", "x=1"),
    (x, [x >= 1, x <= 0], "infeasible", r"\varnothing"),
    (x, [], "unbounded", r"-\infty"),
    (s.Abs(x - 2), [], "optimal", "x=2"),
    (s.sqrt(x), [], "optimal", "x=0"),
    (1 / x, [x > 0], "limit", "0"),
    (x**2, [s.Ne(x, 0)], "limit", "0"),
    ((x - 1) ** 2, [s.Eq(x, 2)], "optimal", "x=2"),
  ],
)
def test_intervals(f, tests, kind, bound):
  r = extrema(f, x, tests, True)["rows"][0]
  assert r["status"] == kind
  assert bound in r["answer"]
  if kind != "optimal":
    assert r["values"] == []


def test_stationary_point():
  assert "국소 극값이 아님" in "".join(extrema(x**3, x, [], True)["proof"])


def test_optimal_set():
  eq = multivariate(x * x + y * y, [x, y], [s.Eq(x + y, 1)], True)
  assert eq["rows"][0]["answer"].count(r"\frac{1}{2}") == 3
  face = multivariate(x + y, [x, y], [x >= 0, y >= 0, x + y <= 1], False)
  assert "여러" in face["title"]
  assert "y=1 - x" in face["rows"][0]["answer"]
  assert "0, 1" in face["rows"][0]["answer"]
  for f, tests, kind in [
    (x, [x >= 1, x <= 0], "infeasible"),
    (x, [x > 1, y > 0], "limit"),
    (x + y, [], "unbounded"),
    (x * y, [], "unbounded"),
    (x * x + y, [], "unbounded"),
    (x * x, [], "optimal"),
    (x * x + y * y, [x + y >= 1], "optimal"),
    (-x * x, [x + y >= 1], "undecided"),
  ]:
    assert multivariate(f, [x, y], tests, True)["rows"][0]["status"] == kind


def test_ridge():
  w = s.MatrixSymbol("w", 2, 1)
  target = s.ImmutableMatrix([2, 4])
  for X, p, expected in [
    (s.eye(2), 1, "[1;2]"),
    (s.Matrix([[1, 1], [2, 2]]), 10, "[(1/2);(1/2)]"),
  ]:
    r = concrete(X, target, w, s.Integer(p), [], [], True)
    assert r["values"][0]["source"] == expected
    assert [v["source"] for v in r["details"]] == ["[1;2]", "[-1;-2]", "5", "5", "10"]
  r = concrete(s.Matrix([[1, 1], [2, 2]]), target, w, s.S.Zero, [], [], False)
  assert "여러" in r["label"]
  assert r["details"][-1]["source"] == "0"


def test_positive_budget_utility_and_multiplier():
  from engine.demand import demand

  a, p, q, m = map(symbol, "apqm")
  tests = [p > 0, q > 0, m > 0, a > 0, a < 1, x > 0, y > 0, p * x + q * y <= m]
  for f in (a * s.log(x) + (1 - a) * s.log(y), x**a * y ** (1 - a)):
    answer = demand(f, [x, y], tests)
    assert answer["rows"][0]["status"] == "optimal"
    assert len(answer["rows"][0]["values"]) == 4
    assert demand(f, [x, y], tests[1:])["rows"][0]["status"] == "undecided"
  r = demand(s.log(x) + s.log(y), [x, y], [x > 0, y > 0, s.Eq(x + 2 * y, 12)])
  assert [v["source"] for v in r["rows"][0]["values"][:2]] == ["6", "3"]


def test_statics_respects_zero_and_envelope():
  from engine.demand import statics

  a, p, m = map(symbol, "apm")
  f = a * m / p
  assert statics(f, p, [], [])["rows"][1]["answer"] == "-1"
  assert statics(f, m, [], [])["rows"][0]["answer"] == s.latex(a / p)
  assert statics(s.S.Zero, m, [], [])["rows"][1]["status"] == "undefined"


def test_projected_candidates_and_failures():
  from engine.projected import numerical_optimum

  def num(n):
    return {"op": "num", "value": str(n)}

  def run(f, tests, minimum, seed, cols=1):
    opts = {
      "starts": {"op": "matrix", "value": str(cols), "args": list(map(num, seed))},
      "precision": num("0.000000001"),
      "maxsteps": num(300),
    }
    return numerical_optimum(f, [x, y] if len(seed) > cols else [x], tests, minimum, opts)[
      "rows"
    ]

  rows = run((x - 2) ** 2 + (y - 1) ** 2, [x + y <= 2, x >= 0, y >= 0], True, [1, 1])
  assert rows[0]["values"][0]["source"] == "[1.5;0.5]"
  assert rows[1]["answer"] == "0.5"
  tests = [s.Eq(x + 2 * y, 12), x > 0, y > 0]
  rows = run(s.log(x) + s.log(y), tests, False, [1, 1])
  assert abs(float(rows[0]["values"][0]["source"][1:].split(";")[0]) - 6) < 1e-6
  assert run(s.log(x) + s.log(y), tests, False, [-1, 1])[0]["status"] == "unresolved"
  assert len(run((x**2 - 1) ** 2, [], True, [-1, 1], 2)) == 4
