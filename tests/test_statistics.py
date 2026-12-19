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


def num(n):
  return {"op": "num", "value": str(n), "args": []}


def test_significance_is_compared_exactly_for_binomial_and_level_keeps_its_exponent():
  import mpmath as mp

  from engine.inference import confidence_level, hypothesis

  with mp.workdps(45):
    assert confidence_level(mp.mpf("0.999999999999")) == "1.0e-10%"
    assert confidence_level(mp.mpf("1e-12")) == "99.9999999999%"
  opts = {"method": "정확 이항", "alt": "좌측", "p0": num("0.5"), "trials": num(3)}
  at = hypothesis(s.S.Zero, [], None, dict(opts, alpha=num("0.125")))
  below = hypothesis(s.S.Zero, [], None, dict(opts, alpha=num("0.124" + "9" * 50)))
  assert at["title"].endswith("가설 기각") and below["title"].endswith("가설 비기각")


def test_hypotheses_tail_and_interval():
  import pytest

  from engine.core import Unsupported
  from engine.inference import hypothesis

  opts = {"alpha": num("0.05"), "null": num(2), "alt": "양측", "method": "한 표본 t"}
  x = s.Matrix([1, 2, 3])
  r = hypothesis(x, [], None, opts)
  values = answers(r)
  assert values["검정통계량 t"] == "0" and values["자유도"] == "2"
  assert float(values["p값 · 근사"]) == 1
  assert abs(float(r["rows"][-1]["answer"]) - (2 + 4.302653 / 3**0.5)) < 1e-6
  welch = hypothesis(
    x.row_join(2 * x - s.ones(3, 1) * 2), [], None, dict(opts, method="Welch t", null=num(0))
  )
  assert answers(welch)["자유도"] == s.latex(s.Rational(50, 17))
  assert answers(welch)["검정통계량 t"] == "0"
  paired = hypothesis((x * 2).row_join(x), [], None, dict(opts, method="대응표본 t"))
  assert paired["rows"] == r["rows"]
  binomial = hypothesis(
    s.S.Zero, [], None, dict(opts, method="정확 이항", alt="좌측", p0=num("0.5"), trials=num(3))
  )
  assert answers(binomial)["p값"] == s.latex(s.Rational(1, 8))
  for data in [s.Matrix([1]), s.ones(3, 1)]:
    with pytest.raises(Unsupported):
      hypothesis(data, [], None, opts)


def test_regression_covariance_and_identification():
  import pytest

  from engine.core import Unsupported
  from engine.regression import fit, regression

  x = s.Matrix([[1, 0], [1, 1], [1, 2]])
  y = s.Matrix([1, 2, 4])
  beta, fitted, e, sse, cov = fit(x, y, False)
  assert beta == s.Matrix([s.Rational(5, 6), s.Rational(3, 2)]) and fitted + e == y
  assert sse == s.Rational(1, 6) and cov[1, 1] == s.Rational(1, 12)
  robust = fit(x, y, True)
  assert robust[0] == beta
  projection = x.pinv()
  assert robust[-1] == 3 * projection * s.diag(*[z * z for z in e]) * projection.T
  opts = {"intercept": "포함", "covariance": "고전적", "alpha": num("0.05")}
  r = regression(x.col(1).row_join(y), [], None, opts)
  assert answers(r)["잔차 자유도"] == "1"
  assert r["report"]["headers"][-1] == "95% 상한"
  origin = regression(x.col(1).row_join(s.ones(3, 1)), [], None, dict(opts, intercept="제외"))
  assert answers(origin)["비중심 R²"] == s.latex(s.Rational(3, 5))
  assert "상수 반응" in str(origin["proof"])
  zeros = regression(x.col(1).row_join(s.zeros(3, 1)), [], None, dict(opts, intercept="제외"))
  assert "R² 미정의" in str(zeros)
  with pytest.raises(Unsupported, match="식별"):
    regression(x.row_join(y), [], None, opts)
  assert "부족" in regression(s.Matrix([[1, 2], [2, 3]]), [], None, opts)["title"]
  assert "상수 반응" in str(regression(x.col(1).row_join(s.ones(3, 1)), [], None, opts))


def expr(op, *args, value=""):
  return {"op": op, "value": value, "args": list(args)}


def test_likelihood_information_and_open_bound():
  from engine.likelihood import likelihood

  x, p = expr("sym", value="x"), expr("sym", value="p")
  bernoulli = expr(
    "+",
    expr("*", x, expr("ln", p)),
    expr("*", expr("-", num(1), x), expr("ln", expr("-", num(1), p))),
  )
  opts = {
    "parameters": "p",
    "method": "기호",
    "lo": num(0),
    "hi": num(1),
    "edge": "포함",
    "loglik": bernoulli,
  }
  r = likelihood(s.Matrix([1, 0, 1, 1]), [], None, opts)
  assert r["rows"][0]["conditions"] == r["rows"][1]["conditions"]
  assert sum(c["origin"] == "domain" for c in r["rows"][1]["conditions"]) == 2
  assert answers(r)["추정치 p"] == s.latex(s.Rational(3, 4))
  assert answers(r)["추정점의 점수"] == "0"
  assert answers(r)["관측정보 역수"] == s.latex(s.Rational(3, 64))
  r = likelihood(s.ones(4, 1), [], None, opts)
  assert any(c["source"] == "p<=1" for c in r["rows"][1]["conditions"])
  assert "경계해" in r["title"] and "표준오차" not in answers(r)
  assert "미도달" in likelihood(s.ones(4, 1), [], None, dict(opts, edge="제외"))["title"]
  # A wider user box cannot extend a probability past 1 even with no failures.
  wide = likelihood(s.ones(4, 1), [], None, dict(opts, hi=num(2)))
  assert answers(wide)["추정치 p"] == "1"
  assert "표준오차" not in answers(wide)
  numeric = likelihood(
    s.ones(4, 1),
    [],
    None,
    dict(
      opts, method="수치", box=expr("matrix", num(0), num(2), value="2"), initial=num("0.5")
    ),
  )
  assert "경계 부근" in numeric["title"]
  assert "미제공" in numeric["rows"][-1]["label"]
  opts.update(
    method="수치",
    box=expr("matrix", num(0), num(4), value="2"),
    initial=num("0.8"),
    loglik=expr("-", expr("ln", p), expr("*", p, x)),
  )
  r = likelihood(s.Matrix([1, 2, 3]), [], None, opts)
  assert "수렴" in r["title"] and "미수렴" not in r["title"]
  assert "0.5" in answers(r)["추정 후보 · 근사"] or "0.499999" in answers(r)["추정 후보 · 근사"]
  opts.update(loglik=expr("*", num(0), p))
  assert "미제공" in likelihood(s.Matrix([1, 2, 3]), [], None, opts)["rows"][-1]["label"]


def test_sweep_exact_endpoints_holes_and_progress():
  import json

  import pytest

  from engine.core import Unsupported
  from engine.sweep import points, sweep

  x = s.symbols("x", real=True)
  opts = {"sequence": "구간", "start": num(0), "stop": num("0.3"), "step": num("0.1")}
  assert points(opts) == [0, s.Rational(1, 10), s.Rational(1, 5), s.Rational(3, 10)]
  assert points(dict(opts, start=num(1), stop=num(-1), step=num(-1))) == [1, 0, -1]
  for step in (0, "0.0001"):
    with pytest.raises(Unsupported):
      points(dict(opts, step=num(step)))
  opts = {"sequence": "목록", "list": expr("matrix", num(-1), num(0), num(1), value="3")}
  assert sweep(x * x, x, [], opts)["chart"]["rows"] == [[-1, 1], [0, 0], [1, 1]]
  skipped = {"sequence": "목록", "list": expr("matrix", num(-1), num(1), value="2")}
  across = sweep(1 / x, x, [("domain", s.Ne(x, 0))], skipped)
  assert across["chart"]["breaks"] == [1]
  hole = sweep(x + 1, x, [("domain", s.Ne(x, 0))], skipped)
  assert hole["chart"]["breaks"] == [1]
  large = sweep(10 ** (400 * x), x, [], opts)
  assert large["report"]["rows"][-1][1] == "1" + 400 * "0"
  assert large["report"]["rows"][0][2] == "완료 · 그래프 범위 밖"
  assert large["chart"]["rows"] == [[0, 1]]
  progress = []
  r = sweep(1 / x, x, [("domain", s.Ne(x, 0))], opts, progress.append)
  assert r["chart"]["breaks"] == [1]
  assert "정의되지" in r["report"]["rows"][1][2]
  assert [v[2] for v in json.loads(progress[-1])["report"]["rows"]] == [
    "완료",
    "미계산",
    "미계산",
  ]
