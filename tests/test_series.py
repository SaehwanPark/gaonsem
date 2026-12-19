import sympy as s

from engine.core import symbol
from engine.series import taylor

x = symbol("x")


def number(v):
  return {"op": "num", "value": str(v)}


def test_taylor_order_and_smoothness():
  def expand(f, a, n):
    return taylor(f, x, [], {"center": number(a), "degree": number(n)})["rows"][0]

  r = expand(s.log(1 + x), 0, 3)
  assert r["truncated"] and "x^{4}" in r["answer"]
  assert not expand(x**2, 1, 2)["truncated"]
  assert expand(s.Abs(x), 0, 1)["status"] == "unresolved"


def test_bound_index_and_endpoints():
  from engine.main import calculate

  def sym(v):
    return {"op": "sym", "value": v, "args": []}

  def series(expr, a=1, b="inf"):
    return calculate(
      {
        "es": [expr],
        "op": "sum",
        "vars": ["k"],
        "inherited": [],
        "assume": [],
        "bindings": [],
        "options": {"start": number(a), "stop": b},
      }
    )

  k = sym("k")
  power = {"op": "^", "value": "", "args": [sym("r"), k]}
  finite = series(k, b=sym("n"))["rows"][0]
  assert any("ℤ" in c["source"] for c in finite["conditions"])
  assert finite["values"] and "k" not in finite["values"][0]["source"]
  assert [r["status"] for r in series(power, 0)["rows"]] == ["expression", "limit", "limit"]
  harmonic = series({"op": "/", "args": [power, k], "value": ""})
  assert [r["status"] for r in harmonic["rows"]] == ["expression", "expression", "limit"]


def test_taylor_comparison_checks_the_whole_interval():
  import math

  import pytest

  from engine.core import Unsupported

  options = {
    "center": number(0),
    "degree": number(5),
    "comparison": "구간 지정",
    "left": number(0),
    "right": number(1),
  }
  log = s.log(1 + x)
  guards = [("domain", x + 1 > 0)]
  r = taylor(log, x, guards, options)
  assert r["chart"]["rows"][-1] == pytest.approx([1, math.log(2), 47 / 60])
  assert "chart" not in taylor(log, x, guards, dict(options, left=number(-1)))
  with pytest.raises(Unsupported):
    taylor(log, x, guards, dict(options, left=number(2)))
