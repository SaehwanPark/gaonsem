import sympy as s

from engine.core import Reader, source, symbol
from engine.main import calculate


def leaf(value):
  return {"op": "sym" if value.isalpha() else "num", "value": value, "args": []}


def binary(op, a, b):
  return {"op": op, "args": [a, b], "value": ""}


def power(a, b, **options):
  return calculate(
    {
      "es": [binary("^", leaf(a), b)],
      "op": "exact",
      "vars": [],
      "bindings": [],
      "assume": [],
      "inherited": [],
      **options,
    }
  )


def test_real_branch_and_zero():
  for p, q, expected in [("1", "3", "-2"), ("2", "6", "-2"), ("2", "3", "4")]:
    assert power("-8", binary("/", leaf(p), leaf(q)))["rows"][0]["answer"] == expected
  assert power("-1", binary("/", leaf("1"), leaf("2")))["rows"][0]["status"] == "undefined"
  assert power("0", leaf("-1"))["rows"][0]["status"] == "undefined"
  assert "0⁰" in power("0", leaf("0"))["proof"][0]
  assert power("-2", leaf("a"))["rows"][0]["status"] == "inapplicable"


def test_symbolic_and_odd_power_derivatives():
  x, a = map(symbol, "xa")
  for v, df in [("x", a * x**a / x), ("a", x**a * s.log(x))]:
    answer = power("x", leaf("a"), op="diff", vars=[v], order=1)["rows"][0]
    assert any(t["source"] == "x>0" for t in answer["conditions"])
    assert answer["values"][0]["source"] == source(df)
  cube = binary("^", leaf("x"), binary("/", leaf("1"), leaf("3")))
  root = Reader().read(cube)
  assert root.subs(x, -8) == -2
  assert root.diff(x).subs(x, -8) == s.Rational(1, 12)
  assert (
    power("x", cube["args"][1], op="diff", vars=["x"], order=1)["rows"][0]["conditions"][0][
      "source"
    ]
    == "x!=0"
  )
