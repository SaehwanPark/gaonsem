import sympy as s

from engine.core import symbol
from engine.matrices import eliminate, matrix_report


def test_rank_and_inverse():
  a = s.Matrix([[1, 2], [3, 4]])
  reply = matrix_report(a, [])["rows"][0]
  assert reply["values"][2]["source"] == "-2"
  assert reply["values"][3]["source"] == "[-2,1;(3/2),(-1/2)]"
  b = s.Matrix([[1, 2], [2, 4]])
  assert eliminate(b)[0] == s.Matrix([[1, 2], [0, 0]])
  assert "역행렬 없음" in matrix_report(b, [])["rows"][0]["label"]
  for a in (s.diag(symbol("a"), 1), s.Matrix([[symbol("a"), 1, 0], [0, 1, 0]])):
    cases = matrix_report(a, [])["rows"]
    assert [r["values"][1]["source"] for r in cases] == ["1", "2"]
    assert [r["conditions"][0]["source"] for r in cases] == ["a=0", "a!=0"]
