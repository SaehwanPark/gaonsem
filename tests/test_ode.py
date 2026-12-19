from engine.ode import solve_ode


def node(op, *args, value=""):
  return {"op": op, "value": value, "args": list(args)}


def num(v):
  return node("num", value=str(v))


def test_separated_equilibrium_is_not_lost():
  y = node("call", node("sym", value="t"), value="y")
  ode = node("=", node("prime", y, value="1"), node("^", y, num(2)))
  initial = node("=", node("call", num(0), value="y"), num(0))
  data = {
    "es": [ode],
    "boundary": [initial],
    "assume": [],
    "inherited": [],
    "context": {"time": "t", "states": ["y"]},
  }
  assert solve_ode(data)["rows"][0]["values"][0]["source"] == "0"


def test_adaptive_output_and_blowup():
  import math

  import sympy as s

  from engine.ivp import trajectory

  t, x, y = s.symbols("t x y", real=True)

  def path(fs, xs, z, end):
    return trajectory(fs, t, xs, list(map(s.Integer, z)), s.S.Zero, end, 40, 1e-9)[0]

  assert abs(path([-y], [y], [1], s.S.One)[-1][1] - math.exp(-1)) < 1e-6
  circle = path([y, -x], [x, y], [1, 0], 2 * s.pi)
  assert abs(circle[-1][1] - 1) + abs(circle[-1][2]) < 1e-5
  assert max(abs(a * a + b * b - 1) for _, a, b in circle) < 1e-5
  assert path([y * y], [y], [1], s.Integer(2))[-1][0] < 1


def test_continuous_spectrum_requires_real_parts():
  import sympy as s

  from engine.phase import classify

  assert "점근 안정" in classify(s.diag(-1, -2))[0]
  assert "안장점" in classify(s.diag(1, -1))[0]
  assert "미확인" in classify(s.Matrix([[0, 1], [-1, 0]]))[0]


def test_discrete_dynamics_and_singular_fixed_point():
  import sympy as s

  from engine.core import symbol
  from engine.recurrence import recurrence

  x = symbol("x")
  options = {"state": "x", "initial": num(0), "periods": num(5)}
  r = recurrence(x / 2 + 1, [], options)
  assert [v[1] for v in r["chart"]["rows"][:3]] == [0, 1, 1.5]
  assert r["rows"][0]["answer"] == "2"
  r = recurrence(s.sqrt(x), [("domain", x >= 0)], options)
  assert len(r["rows"]) == 2 and "미분 불능" in r["rows"][0]["label"]
  assert "미확인" in recurrence(-x, [], options)["rows"][0]["label"]
  y = symbol("y")
  options.update(state="x,y", initial=node("matrix", num(0), num(0), value="1"))
  assert "불안정" in recurrence(s.Matrix([x / 2, 2 * y]), [], options)["rows"][0]["label"]


def test_bellman_boundary_and_policy():
  import pytest
  import sympy as s

  from engine.bellman import bellman
  from engine.core import Unsupported

  opts = {
    "mode": "유한기간",
    "discount": num("0.5"),
    "transition": node("matrix", num(1), num(1), value="1"),
    "periods": num(3),
  }
  reward = s.Matrix([[1, 2]])
  r = bellman(reward, [], opts)
  assert r["chart"]["rows"] == [[0, 3.5], [1, 3.0], [2, 2.0], [3, 0]]
  assert "0기 정책 · 2" in r["proof"]
  assert "동률" in str(bellman(s.Matrix([[2, 2]]), [], opts)["proof"])
  opts.update(mode="할인 무한기간", iterations=num(60), tol=num("0.000000000001"))
  assert abs(bellman(reward, [], opts)["chart"]["rows"][-1][1] - 4) < 3e-12
  assert "미수렴" in bellman(reward, [], dict(opts, iterations=num(1)))["title"]
  with pytest.raises(Unsupported, match="할인율"):
    bellman(reward, [], dict(opts, discount=num(1)))
  for probs in [[1, 1, 0, 1], [-1, 2, 0, 1]]:
    with pytest.raises(Unsupported, match="전이확률"):
      bellman(
        s.Matrix([1, 2]), [], dict(opts, transition=node("matrix", *map(num, probs), value="2"))
      )


def test_linear_comparison_validates_equation_and_both_states():
  import math

  import pytest
  import sympy as s

  from engine.core import Unsupported
  from engine.ivp import compare_linear

  t, y, v = s.symbols("t y v", real=True)
  rows = [[1, 2, 0], [2, 0, 0]]
  compared, note, error = compare_linear([v, -2 * v - 5 * y], t, [y, v], [2, 0], s.S.One, rows)
  assert rows == [[1, 2, 0], [2, 0, 0]]
  assert compared[0] == [1, 2, 0, 2, 0]
  assert compared[1][3:] == pytest.approx(
    [(2 * math.cos(2) + math.sin(2)) / math.e, -5 * math.sin(2) / math.e]
  )
  assert error["rows"][1][1:] == list(map(abs, compared[1][3:])) and "잔차" in note
  for f in (y**2, t * y, y + 1):
    with pytest.raises(Unsupported):
      compare_linear([f], t, [y], [1], 0, [[0, 1]])
