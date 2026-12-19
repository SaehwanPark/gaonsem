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


def test_bases_span_and_are_independent():
  from engine.matrices import bases

  for a in (s.Matrix([[1, 2, 3], [2, 4, 6]]), s.eye(2), s.zeros(2, 3)):
    m, pivots, _, _ = eliminate(a)
    null, columns, rows = bases(a, m, pivots)
    assert null.rank() == null.cols == a.cols - a.rank()
    assert a * null == s.zeros(a.rows, null.cols)
    assert columns == a[:, pivots] and columns.rank() == rows.rank() == a.rank()
    assert a.col_join(rows).rank() == a.rank()
