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
