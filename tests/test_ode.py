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
