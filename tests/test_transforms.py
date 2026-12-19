import sympy as s

from engine.laplace import laplace


def node(op, *args, value=""):
  return {"op": op, "value": value, "args": list(args)}


def num(n):
  return node("num", value=str(n))


def sym(n):
  return node("sym", value=n)


def transform(expr, mode):
  return {
    "options": {"time": "t", "image": "s", "direction": mode},
    "es": [expr],
    "assume": [],
    "inherited": [],
  }


def test_inverse_keeps_a_canceled_pole_out_of_the_reused_expression():
  z = sym("s")
  f = node("/", node("-", z, num(1)), node("-", node("^", z, num(2)), num(1)))
  out = laplace(transform(f, "역변환"))
  image, plane, restored = out["rows"]
  assert plane["answer"] == r"\operatorname{Re}(s)>-1"
  assert {c["origin"] for c in image["conditions"]} == {"domain", "branch"}
  assert [c["source"] for c in restored["conditions"]] == ["t>=0"]


def test_second_order_initial_terms_with_an_irrational_leading_coefficient():
  y = node("call", sym("t"), value="y")
  y0 = node("call", num(0), value="y")
  leading = node("*", node("sqrt", num(2)), node("prime", y, value="2"))
  data = transform(node("=", node("+", leading, y), num(0)), "초기값 문제")
  data.update(
    context={"time": "t", "states": ["y"]},
    boundary=[node("=", y0, num(2)), node("=", node("prime", y0, value="1"), num(-3))],
  )
  z = s.Symbol("s", real=True)
  expected = s.cancel(s.sqrt(2) * (2 * z - 3) / (s.sqrt(2) * z**2 + 1))
  out = laplace(data)
  assert out["rows"][0]["answer"] == s.latex(expected)
  assert out["rows"][-1]["label"] == "초기값 해"


def test_causal_pair_roc_and_origin_sign():
  t, z = s.symbols("t s", real=True)
  r = laplace(transform(node("exp", node("*", num(-2), sym("t"))), "순변환"))
  assert r["rows"][0]["answer"] == s.latex(1 / (z + 2))
  assert r["rows"][1]["answer"] == r"\operatorname{Re}(s)>-2"
  assert r["rows"][2]["answer"] == s.latex(s.exp(-2 * t))
  inv = laplace(
    transform(node("/", num(1), node("+", node("^", sym("s"), num(2)), num(1))), "역변환")
  )
  assert inv["rows"][2]["answer"] == s.latex(s.sin(t))
  y = node("call", sym("t"), value="y")
  eq = node("=", node("+", node("prime", y, value="1"), node("*", num(2), y)), num(0))
  data = transform(eq, "초기값 문제")
  data.update(
    context={"time": "t", "states": ["y"]},
    boundary=[node("=", node("call", num(0), value="y"), num(3))],
  )
  r = laplace(data)
  assert r["rows"][2]["answer"] == s.latex(3 * s.exp(-2 * t))
  assert (
    "미평가" in laplace(transform(node("exp", node("^", sym("t"), num(2))), "순변환"))["title"]
  )


def test_odd_gaussian_spectrum_has_the_imaginary_sign_for_each_convention():
  from engine.fourier import angular, both_sides

  t, w = s.symbols("t w", real=True)
  f = t * s.exp(-(t**2))
  expected = -s.I * s.sqrt(s.pi) * w * s.exp(-(w**2) / 4) / 2
  assert s.simplify(both_sides(f, t, w, False) - expected) == 0
  assert s.simplify(both_sides(expected, w, t, True) - f) == 0
  rows = angular(f, t, w)["rows"]
  assert not rows[0]["values"] and rows[1]["answer"] == s.latex(f)


def test_fourier_coefficients_and_both_inverse_branches():
  from engine.fourier import angular, series

  t, w = s.symbols("t w", real=True)
  n = s.Symbol("n", integer=True, positive=True)
  opts = {"period": node("*", num(2), node("const", value="pi")), "harmonics": num(5)}
  r = series(t, t, opts)
  assert r["rows"][1]["answer"] == "0"
  assert r["rows"][2]["answer"] == s.latex(s.simplify(2 * (-1) ** (n + 1) / n))
  assert r["rows"][-1]["answer"] == "0"
  r = series(s.sin(3 * t), t, opts)
  assert r["rows"][3]["answer"] == s.latex(s.sin(3 * t))
  r = angular(s.exp(-s.Abs(t)), t, w)
  assert r["rows"][0]["answer"] == s.latex(2 / (1 + w**2))
  assert r["rows"][1]["answer"] == s.latex(s.exp(-s.Abs(t)))
  result = angular(2 / (1 + w**2), t, w, inverse=True)
  assert result["rows"][0]["answer"] == s.latex(s.exp(-s.Abs(t)))
  assert result["rows"][1]["answer"] == s.latex(2 / (1 + w**2))
  # A positive-frequency formula would incorrectly grow on the negative half-line.
  assert angular(2 / (1 + t**2), t, w)["rows"][0]["answer"] == s.latex(
    2 * s.pi * s.exp(-s.Abs(w))
  )
  assert "분포" in angular(s.cos(t), t, w)["title"]
