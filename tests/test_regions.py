import sympy as s

from engine.core import symbol
from engine.regions import solve_region

x, y = map(symbol, "xy")


def test_intervals_and_excluded_pole():
  reply = solve_region([x], [(x - 1) / (x + 2) >= 0], [("domain", s.Ne(x, -2))])
  assert len(reply["rows"]) == 2
  assert [r["conditions"][0]["source"] for r in reply["rows"]] == ["x<-2", "x>=1"]
  r = solve_region([x], [x**2 < 4, x >= 0], [])
  assert {c["source"] for c in r["rows"][0]["conditions"]} == {"x>=0", "x<2"}
  assert solve_region([x], [x > 0, x < 0], [])["title"] == "해 없음"
  assert solve_region([x, y], [x * y < 1], [])["title"] == "영역 미해결"
