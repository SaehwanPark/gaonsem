import sympy as s

from engine.core import symbol
from engine.integrals import primitive

x, y = map(symbol, "xy")


def test_primitive_reuse_and_real_branches():
  assert primitive(2 * x, x, [])["rows"][0]["values"][0]["source"] == "(x)^(2)"
  assert "C_{1}(y)" in primitive(x * y, x, [])["rows"][0]["answer"]
  r = primitive(1 / x, x, [("domain", s.Ne(x, 0))])
  assert len(r["rows"]) == 2
  for i, branch in enumerate(r["rows"], 1):
    assert "C_{" + str(i) + "}" in branch["answer"]
    assert branch["values"][0]["source"] == "ln(abs(x))"
  assert "특수함수" in primitive(s.exp(-x * x), x, [])["rows"][0]["label"]
