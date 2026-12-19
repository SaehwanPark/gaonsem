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


def test_local_roots_and_failure_modes():
  from engine.roots import roots

  def number(v):
    return {"op": "num", "value": str(v)}

  opts = {
    "search": "구간",
    "left": number(0),
    "right": number(1),
    "iterations": number(100),
    "accuracy": number(15),
  }
  r = roots([s.cos(x) - x], [x], [], opts)
  t = float(r["rows"][0]["answer"])
  assert abs(t - 0.739085133215) < 1e-10 and abs(float(s.cos(t)) - t) < 1e-10
  assert (
    roots([1 / x], [x], [], {**opts, "left": number(-1)})["rows"][0]["status"] == "unresolved"
  )
  assert (
    roots([s.cos(x) - x], [x], [], {**opts, "iterations": number(1)})["rows"][0]["status"]
    == "unresolved"
  )
  seed = {"op": "matrix", "value": "1", "args": [number("0.7")] * 2}
  r = roots([x * x + y * y - 1, x - y], [x, y], [], {**opts, "search": "초깃값", "seed": seed})
  assert all(abs(float(v["answer"]) - 2 ** (-0.5)) < 1e-10 for v in r["rows"])
