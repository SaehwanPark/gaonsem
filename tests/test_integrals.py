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


def test_improper_and_principal_value():
  from engine.integrals import definite

  def integral(f, a, b, method="일반"):
    def point(v):
      return v if isinstance(v, str) else {"op": "num", "value": str(v)}

    return definite(f, x, [], {"lower": point(a), "upper": point(b), "method": method})

  assert integral(6 - x, 0, 6)["rows"][0]["answer"] == "18"
  assert integral(6 - x, 6, 0)["rows"][0]["answer"] == "-18"
  assert integral(1 / x, -1, 1)["title"] == "이상적분 발산"
  assert integral(1 / x, -1, 1, "코시 주값")["rows"][0]["answer"] == "0"
  assert integral(s.exp(-x), 0, "inf")["rows"][0]["answer"] == "1"
  assert integral(1 / s.sqrt(x), 0, 1)["rows"][0]["answer"] == "2"


def test_quadrature_does_not_certify_or_cancel_divergence():
  from decimal import Decimal

  from engine.integrals import definite

  def num(n):
    return {"op": "num", "value": str(n)}

  for f, ref in [(s.exp(-x * x), "0.746824132812427"), (1 / s.sqrt(x), "2")]:
    options = {
      "lower": num(0),
      "upper": num(1),
      "method": "수치",
      "tolerance": num("0.000000000001"),
      "budget": num(10000),
    }
    r = definite(f, x, [], options)
    approx = r["rows"][0]["approximate"]
    assert not approx["guaranteed"]
    assert abs(Decimal(approx["decimal"]) - Decimal(ref)) < Decimal("1e-10")
  assert definite(1 / x, x, [], {**options, "lower": num(-1)})["title"] == "이상적분 발산"
  assert definite(x, x, [], {**options, "budget": num(1)})["title"] == "수렴 미확인"
