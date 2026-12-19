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


def test_eigen_multiplicities_and_orthogonal_diagonalization():
  from engine.matrices import eigen_report

  rotation = s.Matrix([[0, -1], [1, 0]])
  assert eigen_report(rotation, [])["title"] == "실수 대각화 불가"
  assert eigen_report(rotation, [], True)["title"] == "복소수 대각화 가능"
  jordan = eigen_report(s.Matrix([[1, 1], [0, 1]]), [])
  assert "대수적 중복도 2 · 기하적 중복도 1" in jordan["rows"][1]["label"]
  symmetric = eigen_report(s.Matrix([[2, 1], [1, 2]]), [])
  assert [r["values"][0]["source"] for r in symmetric["rows"][1:3]] == ["1", "3"]
  assert "PᵀP=I" in "".join(symmetric["proof"])


def test_pivot_and_reduced_qr():
  from engine.decompose import decompose

  lu = decompose(s.Matrix([[0, 1], [2, 3]]), [], {"factorization": "LU"})
  assert lu["rows"][0]["values"][0]["source"] == "[0,1;1,0]"
  assert "랭크 부족" in decompose(s.ones(2), [], {"factorization": "QR"})["title"]
  b = {"op": "matrix", "value": "1", "args": [{"op": "num", "value": v} for v in "123"]}
  qr = decompose(s.Matrix([[1, 0], [1, 1], [1, 2]]), [], {"factorization": "QR", "rhs": b})
  assert qr["rows"][-2]["values"][0]["source"] == "[1;1]"
  assert qr["rows"][-1]["values"][0]["source"] == "[0;0;0]"


def test_svd_threshold_and_minimum_norm():
  from engine.decompose import svd_report

  def svd(a, t="0.000000000001", b=None):
    return svd_report(a, [], {"cutoff": {"op": "num", "value": t}, **({"rhs": b} if b else {})})

  assert svd(s.diag(3, 2))["rows"][1]["answer"] == "1.5"
  b = {"op": "matrix", "value": "1", "args": [{"op": "num", "value": "2"}] * 2}
  result = svd(s.ones(2), b=b)
  assert result["rows"][-2]["values"][0]["source"] == "[1.0;1.0]"
  a = s.diag(1, s.Rational(1, 10**10))
  assert svd(a)["title"].endswith("2")
  assert svd(a, "0.00000001")["title"].endswith("1")
