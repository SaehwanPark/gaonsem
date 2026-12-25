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


def test_abstract_matrix_calculus_contracts():
  from engine.main import calculate

  n, p = s.symbols("n p", integer=True, positive=True)
  A = s.MatrixSymbol("A", n, n)
  dA = s.MatrixSymbol("dA", n, n)
  X = s.MatrixSymbol("X", n, p)
  ctx = Context(
    [
      {
        "key": "A",
        "kind": "matrix",
        "rows": "n",
        "cols": "n",
        "symmetric": True,
        "invertible": True,
        "pd": True,
        "value": None,
      },
      {
        "key": "X",
        "kind": "matrix",
        "rows": "n",
        "cols": "p",
        "symmetric": False,
        "fullColRank": True,
        "value": None,
      },
      {
        "key": "y",
        "kind": "vector",
        "rows": "n",
        "cols": "1",
        "symmetric": False,
        "value": None,
      },
      {
        "key": "beta",
        "kind": "vector",
        "rows": "p",
        "cols": "1",
        "symmetric": False,
        "value": None,
      },
    ]
  )
  # d logdet(A) = tr(A^{-1} dA)
  title, d_logdet, notes = derivative(expr("logdet", sym("A")), A, "differential", ctx)
  assert title == "전미분"
  assert d_logdet == s.Trace(s.Inverse(A) * dA)
  assert any("양의 정부호" in note for note in notes)
  assert derivative(expr("logdet", sym("A")), A, "gradient", ctx)[1] == s.Inverse(A)

  # d(A^{-1}) = -A^{-1} dA A^{-1}
  _, d_inv, _ = derivative(expr("inv", sym("A")), A, "differential", ctx)
  assert d_inv == -s.Inverse(A) * dA * s.Inverse(A)

  # OLS F(beta) = (y - X beta)^T (y - X beta)
  res_vec = expr("-", sym("y"), expr("*", sym("X"), sym("beta")))
  ols_obj = expr("*", expr("transpose", res_vec), res_vec)
  _, grad_ols, _ = derivative(ols_obj, ctx.table["beta"], "gradient", ctx)
  assert grad_ols.expand() == (2 * X.T * (X * ctx.table["beta"] - ctx.table["y"])).expand()
  _, hess_ols, ols_notes = derivative(ols_obj, ctx.table["beta"], "hessian", ctx)
  assert hess_ols == 2 * X.T * X
  assert any("full column rank" in note for note in ols_notes)

  # Numeric 2x2 cross-check for d(logdet A) = tr(A^{-1} dA) and d(A^{-1}) = -A^{-1} dA A^{-1}
  a11, a12, a22 = s.symbols("a11 a12 a22", real=True)
  M = s.Matrix([[a11, a12], [a12, a22]])
  inv_M = M.inv()
  assert s.simplify(s.diff(s.log(M.det()), a11) - inv_M[0, 0]) == 0
  assert s.simplify(s.diff(inv_M, a11) + inv_M * s.Matrix([[1, 0], [0, 0]]) * inv_M) == s.zeros(
    2
  )

  # Non-square matrix rejected explicitly for logdet/inv
  import pytest

  from engine.core import Unsupported

  with pytest.raises(Unsupported):
    calculate(
      {
        "op": "gradient",
        "es": [expr("logdet", sym("X"))],
        "vars": ["X"],
        "inherited": [],
        "assume": [],
        "bindings": [],
        "declarations": [
          {
            "key": "X",
            "kind": "matrix",
            "rows": "n",
            "cols": "p",
            "symmetric": False,
            "value": None,
          }
        ],
      }
    )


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
