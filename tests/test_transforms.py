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


def test_dft_limits_and_readable_column_names():
  import pytest

  from engine.core import Unsupported
  from engine.dft import spectrum

  signal = s.Matrix([(-1) ** k for k in range(200)])
  out = spectrum(signal, [], None, {"rate": num(8)})
  bins = out["report"]["rows"]
  assert len(bins) == 101 and bins[-1][:2] == ["4", "1"]
  assert "신호 열 1 ·" in out["proof"][1]
  with pytest.raises(Unsupported, match="200행"):
    spectrum(s.ones(201, 1), [], None, {"rate": num(8)})
  with pytest.raises(Unsupported, match="표본률"):
    spectrum(signal, [], None, {"rate": num("0.0000000000009999999999999999999999")})


def test_one_sided_dft_preserves_dc_nyquist_and_inverse():
  import math

  import pytest

  from engine.core import Unsupported
  from engine.dft import analyze, spectrum

  bins, error, _ = analyze([math.cos(2 * math.pi * k / 8) for k in range(8)], 8)
  assert abs(bins[1][1] - 1) < 1e-13 and bins[1][0] == 1 and error < 1e-13
  assert bins[0][2] is None
  weak = analyze([1.0 + 2e-13, 1.0 - 2e-13], 8)[0][1]
  assert 1e-13 < weak[1] < 3e-13 and weak[2] is None
  sample = {"columns": ["y"], "used": [1, 3, 4], "excluded": [2]}
  with pytest.raises(Unsupported, match="결측"):
    spectrum(s.Matrix([1, 2, 3]), [], sample, {"rate": num(8)})
  with pytest.raises(Unsupported, match="너무 작아"):
    spectrum(s.Matrix([1, s.Rational(1, 10**500)]), [], None, {"rate": num(8)})
  assert analyze([1] * 8, 8)[0][0][1] == 1
  assert analyze([(-1) ** k for k in range(8)], 8)[0][-1][1] == 1
  assert analyze([math.cos(2 * math.pi * 3 * k / 7) for k in range(7)], 7)[0][-1][
    1
  ] == pytest.approx(1)
  with pytest.raises(Unsupported, match="시간 간격"):
    spectrum(s.Matrix([[0, 1], [1, 1], [3, 2]]), [], None, {"rate": num(1)})
  with pytest.raises(Unsupported, match="표본률"):
    spectrum(s.Matrix([1, 2]), [], None, {"rate": num(0)})


def test_canceled_imaginary_roots_and_repeated_denominators_are_not_transfer_poles():
  from engine.main import calculate

  def model(f):
    return calculate(
      {
        "op": "control",
        "options": {"representation": "전달함수 G(s)", "duration": num(5), "omega": num(1)},
        "es": [f],
        "inherited": [],
        "assume": [],
        "vars": [],
        "bindings": [],
      }
    )

  denominator = node("+", node("^", sym("s"), num(2)), num(1))
  canceled = model(node("/", denominator, denominator))
  assert "입출력 안정" in canceled["title"] and "내부 안정성 별도 확인" in canceled["title"]
  assert "허수축" in canceled["rows"][2]["label"]
  assert canceled["rows"][0]["conditions"][0]["origin"] == "domain"
  part = node("/", num(1), node("+", sym("s"), num(1)))
  repeated = model(node("+", part, part))
  assert "별도 확인" not in repeated["title"]


def test_proper_control_hidden_mode_and_frequency_break():
  import math

  import pytest

  from engine.control import control
  from engine.core import Unsupported

  z = s.symbols("s", real=True)
  opts = {"representation": "전달함수 G(s)", "duration": num(5), "omega": num(1)}
  r = control(1 / (z + 1), [], opts)
  assert abs(float(r["rows"][3]["answer"]) + 3.01029996) < 1e-7
  assert float(r["rows"][4]["answer"]) == -45
  assert abs(r["chart"]["rows"][-1][1] - (1 - math.exp(-5))) < 1e-7
  assert "우반평면" in control(1 / (z - 1), [], opts)["title"]
  resonance = control(1 / (z * z + 1), [], opts)
  assert "허수축" in resonance["title"] and resonance["charts"][0]["breaks"] == [100]
  opts.update(
    representation="상태행렬 A",
    B=node("matrix", num(1), value="1"),
    C=node("matrix", num(1), value="1"),
    D=num(0),
  )
  assert control(s.Matrix([[-1]]), [], opts)["rows"] == r["rows"]
  with pytest.raises(Unsupported):
    control(s.diag(-1, 1), [], opts)
  opts.update(
    B=node("matrix", num(1), num(0), value="1"), C=node("matrix", num(1), num(0), value="2")
  )
  hidden = control(s.diag(-1, 1), [], opts)
  assert "입출력 안정 · 내부 불안정" in hidden["title"]
  assert (
    "가려진 내부 모드" in hidden["rows"][2]["label"]
    and "우반평면" in hidden["rows"][2]["label"]
  )


def test_explicit_heat_grid_stability_and_refinement():
  import pytest

  from engine.core import Unsupported
  from engine.heat import heat

  x = s.symbols("x", real=True)
  opts = {
    k: num(v)
    for k, v in (
      ("length", 1),
      ("diffusivity", 1),
      ("duration", "0.1"),
      ("left", 0),
      ("right", 0),
      ("dx", "0.02"),
      ("dt", "0.0001"),
    )
  }
  sine = s.sin(s.pi * x)

  def error(options):
    r = heat(sine, [], options)
    assert len(r["heat"]["times"]) == 101
    import math

    return max(
      abs(u - math.exp(-(math.pi**2) / 10) * math.sin(math.pi * x))
      for x, u in zip(r["heat"]["positions"], r["heat"]["values"][-1], strict=True)
    )

  with pytest.raises(Unsupported, match="100만"):
    heat(sine, [], dict(opts, dx=num("0.01"), dt=num("0.000002")))
  fine = error(opts)
  coarse = error(dict(opts, dx=num("0.04"), dt=num("0.0004")))
  assert fine < 0.001 and fine < coarse
  with pytest.raises(Unsupported, match="불안정"):
    heat(sine, [], dict(opts, dt=num("0.001")))
  r = heat(s.Integer(5), [], dict(opts, left=num(5), right=num(5)))
  assert all(v == 5 for rec in r["heat"]["values"] for v in rec)
