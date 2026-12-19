import sympy as s

from engine.statistics import describe


def answers(result):
  return {r["label"]: r["answer"] for r in result["rows"]}


def test_descriptive_statistics_original_scale_and_missing_rows():
  x = s.Matrix([1, 2, 3])
  table = x.row_join(x * 2)
  sample = {"columns": ["x", "y"], "used": [1, 3, 4], "excluded": [2]}
  r = describe(table, [], sample)
  stats = answers(r)
  assert stats["x 평균"] == stats["x 중앙값"] == "2"
  assert stats["x 표본분산"] == stats["x 표본 표준편차"] == "1"
  assert stats["x 모집단분산"] == s.latex(s.Rational(2, 3))
  assert stats["x · y 상관계수"] == "1" and stats["x · y 표본 공분산"] == "2"
  assert "결측 제외 행 · 2" in r["proof"]
  descending = answers(describe(x.row_join(-2 * x), [], sample))
  assert descending["y 중앙값"] == "-4"
  assert descending["x · y 표본 공분산"] == "-2"
  assert descending["x · y 상관계수"] == "-1"
  shuffled = s.Matrix([[3, 1], [1, 1], [2, 0]])
  assert answers(describe(shuffled, [], sample))["x · y 상관계수"] == "0"
  assert "상수 열" in describe(x.row_join(s.ones(3, 1)), [], None)["rows"][-1]["label"]
  assert "미정의" in str(describe(s.Matrix([1]), [], None))
  assert describe(x.T, [], None)["rows"][0]["answer"] == "3"
