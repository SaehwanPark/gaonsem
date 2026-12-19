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
