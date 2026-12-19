import sympy as s

from engine.calculus import Context, components, derivative
from engine.core import symbol


def expr(op, *args, value=""):
  return {"op": op, "args": list(args), "value": value}


def sym(name):
  return expr("sym", value=name)


def squared(x):
  return expr("^", expr("norm", x), expr("num", value="2"))


def test_quadratic_and_ridge():
  m, n = s.symbols("m n", integer=True, positive=True)
  w = s.MatrixSymbol("w", n, 1)
  X = s.MatrixSymbol("X", m, n)
  A = s.MatrixSymbol("A", n, n)
  y = s.MatrixSymbol("y", m, 1)
  ctx = Context([])
  ctx.table = {"w": w, "X": X, "A": A, "y": y}
  quadratic = expr("*", expr("*", expr("transpose", sym("w")), sym("A")), sym("w"))
  grad = derivative(quadratic, w, "gradient", ctx)[1]
  assert grad == (A + A.T).expand() * w or grad == A * w + A.T * w
  assert derivative(quadratic, w, "hessian", ctx)[1] == A + A.T
  ctx.symmetric[A.T] = A
  assert derivative(quadratic, w, "gradient", ctx)[1] == 2 * A * w
  residual = expr("-", expr("*", sym("X"), sym("w")), sym("y"))
  ridge = expr("+", squared(residual), expr("*", sym("lambda"), squared(sym("w"))))
  l = symbol("lambda")
  gradient = derivative(ridge, w, "gradient", ctx)[1]
  assert gradient.expand() == (2 * X.T * (X * w - y) + 2 * l * w).expand()
  assert derivative(ridge, w, "hessian", ctx)[1] == 2 * X.T * X + 2 * l * s.Identity(n)
  assert derivative(squared(sym("X")), X, "gradient", ctx)[1] == 2 * X
  assert derivative(residual, w, "jacobian", ctx)[1] == X


def test_component_order():
  a, b = map(symbol, "ab")
  assert components(a * b, [b, a], "gradient")[1] == s.Matrix([a, b])
  assert components(a * b, [a, b], "hessian")[1] == s.Matrix([[0, 1], [1, 0]])
  assert components(s.Matrix([a * b, b**2]), [a, b], "jacobian")[1] == s.Matrix(
    [[b, a], [0, 2 * b]]
  )


def test_all_component_domains_and_assignments():
  from engine.main import calculate

  x, y = sym("x"), sym("y")
  root = expr("sqrt", x)
  data = {"vars": ["x", "y"], "inherited": [], "assume": [], "bindings": [], "declarations": []}
  for op, node in [
    ("gradient", expr("+", root, y)),
    ("jacobian", expr("matrix", root, y, value="1")),
    ("hessian", expr("+", root, expr("^", y, expr("num", value="2")))),
  ]:
    request = {**data, "op": op, "es": [node]}
    reply = calculate(request)
    row = reply["rows"][0]
    assert ("branch", "x>0") in [(c["origin"], c["source"]) for c in row["conditions"]]
    assert "미확인" in "".join(reply["proof"])
    for value in ("0", "1"):
      request["declarations"] = [
        {"key": "x", "kind": "scalar", "value": expr("num", value=value)}
      ]
      result = calculate(request)
      if value == "0":
        assert result["rows"][0]["status"] == "inapplicable"
      else:
        assert len(result["rows"]) == 2
  for node in (
    expr("sqrt", expr("^", x, expr("num", value="4"))),
    expr("+", expr("*", x, x), expr("*", y, y)),
  ):
    assert not calculate({**data, "op": "gradient", "es": [node]})["rows"][0]["conditions"]
