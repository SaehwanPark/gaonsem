import mpmath as mp
import pytest
import sympy as s

from engine.core import Unsupported
from engine.distributions import cdf, density, distribution, inverse


def num(n):
  return {"op": "num", "value": str(n), "args": []}


def test_discrete_probabilities_and_inverse():
  opts = {"family": "이항", "trials": num(3), "prob": num("0.5"), "measure": "확률·밀도"}
  r = distribution(s.Integer(2), [], opts)
  assert [z["values"][0]["source"] for z in r["rows"]] == ["(3/8)", "(7/8)", "(1/8)"]
  assert (
    distribution(s.Rational(7, 8), [], dict(opts, measure="분위수"))["rows"][0]["answer"] == "2"
  )
  r = distribution(s.S.Zero, [], dict(opts, family="포아송", mean=num(2)))
  assert r["rows"][0]["answer"] == s.latex(s.exp(-2))
  with pytest.raises(Unsupported, match="확률"):
    distribution(s.S.Zero, [], dict(opts, prob=num(2)))


def test_interior_quantiles_recover_the_small_tail_without_endpoint_rounding():
  with mp.workdps(50):
    for name, a, p in [("정규", 0, "1e-80"), ("카이제곱", 1, "1e-45"), ("F", 1, "1e-45")]:
      target = mp.mpf(p)
      z = inverse(name, target, mp.mpf(a))
      assert mp.isfinite(z)
      assert abs(cdf(name, z, mp.mpf(a)) / target - 1) < mp.mpf("1e-22")
    with pytest.raises(Unsupported, match="역검산"):
      inverse("카이제곱", mp.mpf("1e-140"), mp.mpf(1))
    assert inverse("정규", mp.mpf("0.5"), mp.mpf(-7), mp.mpf(2)) == -7


def test_continuous_probabilities_and_inverse():
  with mp.workdps(50):
    for name, a, b in [
      ("정규", 0, 1),
      ("t", 10, 1),
      ("카이제곱", 4, 1),
      ("F", 5, 10),
      ("지수", 2, 1),
    ]:
      p = mp.mpf("0.975")
      a, b = mp.mpf(a), mp.mpf(b)
      z = inverse(name, p, a, b)
      assert abs(cdf(name, z, a, b) - p) < 1e-22
      assert abs(cdf(name, z, a, b, True) - (1 - p)) < 1e-22
      assert (
        abs(
          mp.diff(lambda v, name=name, a=a, b=b: cdf(name, v, a, b), z) - density(name, z, a, b)
        )
        < 1e-22
      )
      if name == "정규":
        assert abs(z - 1.959964) < 1e-6 and cdf(name, 0, a, b) == mp.mpf("0.5")
      if name == "t":
        assert abs(z - 2.228139) < 1e-6
  with pytest.raises(Unsupported, match="자유도"):
    distribution(s.S.Zero, [], {"family": "t", "measure": "확률·밀도", "df": num(0)})


def node(op, *args, value=""):
  return {"op": op, "value": value, "args": list(args)}


def test_zero_probability_removes_an_undefined_outcome_only_under_its_condition():
  from engine.core import symbol
  from engine.moments import moments

  x = symbol("x")
  guard = [("domain", s.Ne(x, 0))]

  def reciprocal(p):
    return moments(1 / x, guard, {"law": "베르누이", "p": p})["rows"]

  for answer in reciprocal(node("sym", value="p")):
    assert any(c["source"] == "p=1" for c in answer["conditions"])
  assert [r["answer"] for r in reciprocal(num(1))] == ["1", "0"]
  assert reciprocal(num(0))[0]["status"] == "undefined"


def test_moments_normalization_covariance_and_divergence():
  from engine.core import symbol
  from engine.moments import moments

  x = symbol("x")
  var = node("sym", value="x")
  r = moments(x, [], {"law": "베르누이", "p": node("sym", value="p")})
  assert r["rows"][0]["answer"] == "p" and len(r["rows"][0]["conditions"]) == 2
  for prob in (0, 1):
    assert moments(x, [], {"law": "베르누이", "p": num(prob)})["rows"][1]["answer"] == "0"
  opts = {"law": "밀도", "lo": num(0), "hi": num(1), "density": node("*", num(2), var)}
  r = moments(x, [], opts)
  assert [v["values"][0]["source"] for v in r["rows"]] == ["(2/3)", "(1/18)"]
  r = moments(
    x, [], dict(opts, lo=num(1), hi="inf", density=node("/", num(1), node("^", var, num(2))))
  )
  assert "발산" in r["title"]
  r = moments(
    x,
    [],
    {
      "law": "결합표",
      "joint": node("matrix", *map(num, [0, 0, "0.5", 1, 1, "0.5"]), value="3"),
    },
  )
  assert r["rows"][-1]["values"][0]["source"] == "(1/4)"
  for weights, diagnostic in [([0, -1, 1, 2], "음수"), ([0, 1, 1, 1], "합")]:
    r = moments(
      x, [], {"law": "확률표", "distribution": node("matrix", *map(num, weights), value="2")}
    )
    assert diagnostic in r["title"]
  assert (
    moments(x**2, [], {"law": "정규", "mu": num(0), "sd": num(1)})["rows"][1]["answer"] == "2"
  )
