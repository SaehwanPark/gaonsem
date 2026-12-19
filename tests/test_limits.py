import sympy as s

from engine.core import symbol
from engine.limits import limits

x = symbol("x")


def test_sides_domain_and_oscillation():
  def at_zero(f):
    return limits(
      f, x, [("domain", s.Ne(x, 0))], {"point": {"op": "num", "value": "0"}, "side": "양쪽"}
    )

  r = at_zero(s.sin(x) / x)
  assert r["rows"][0]["answer"] == "1" and "정의되지" in "".join(r["proof"])
  assert [r["answer"] for r in at_zero(1 / x)["rows"]] == [r"-\infty", r"\infty"]
  assert all("진동" in r["label"] and not r["values"] for r in at_zero(s.sin(1 / x))["rows"])
  assert (
    limits(x / (x + 1), x, [], {"point": "inf", "side": "양쪽"})["rows"][0]["answer"] == "1"
  )
