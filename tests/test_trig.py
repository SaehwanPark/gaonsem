import sympy as s

from engine.core import Reader, source, symbol
from engine.main import calculate
from engine.plot import graph


def trig(op, value):
  return {"op": op, "args": [value], "value": ""}


def test_radians_domains_and_principal_values():
  def run(op, arg):
    return calculate(
      {
        "es": [trig(op, arg)],
        "op": "exact",
        "vars": [],
        "bindings": [],
        "assume": [],
        "inherited": [],
      }
    )

  def num(n):
    return {"op": "num", "value": str(n), "args": []}

  def angle(n):
    return {"op": "/", "args": [{"op": "const", "value": "pi"}, num(n)], "value": ""}

  for name, arg, answer in [
    ("tan", angle(4), "1"),
    ("asin", num(1), r"\frac{\pi}{2}"),
    ("acos", num(-1), r"\pi"),
    ("atan", num(0), "0"),
    ("tanh", num(0), "0"),
  ]:
    r = run(name, arg)
    assert r["rows"][0]["answer"] == answer
    if name.startswith("a"):
      assert "주값" in r["proof"][0]
  for name, arg in [("tan", angle(2)), ("asin", num(2))]:
    assert run(name, arg)["rows"][0]["status"] == "undefined"


def test_tangent_poles_and_hyperbolic_derivative():
  x = symbol("x")
  node = {"op": "sym", "value": "x", "args": []}
  reader = Reader()
  assert source(reader.read(trig("sinh", node)).diff(x)) == "cosh(x)"
  f = reader.read(trig("tan", node))
  g = graph(
    f, x, reader.guards, {"values": {}, "x": [-2, 2], "y": [], "original": None, "points": []}
  )["graph"]
  assert g["breaks"] == [float(-s.pi / 2), float(s.pi / 2)]
  assert len(g["paths"]) == 3
