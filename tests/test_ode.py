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
