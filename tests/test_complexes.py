import sympy as s

from engine.core import Reader, source
from engine.main import calculate


def test_complex_branches():
  reader = Reader(complex_mode=True)
  minus = {"op": "num", "value": "-1"}
  for op, v in [("sqrt", s.I), ("ln", s.I * s.pi)]:
    assert reader.read({"op": op, "args": [minus], "value": ""}) == v
  assert source(s.I) == r"\mathrm{i}"
  for value, expected in [
    ({"op": "const", "value": "i"}, r"\frac{\pi}{2}"),
    ({"op": "num", "value": "0"}, ""),
  ]:
    reply = calculate(
      {
        "system": "complex",
        "op": "complex",
        "es": [value],
        "bindings": [],
        "inherited": [],
        "options": {"form": "극형식"},
      }
    )
    assert reply["rows"][-1]["answer"] == expected
