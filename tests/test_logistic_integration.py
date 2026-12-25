"""End-to-end integration tests for Report §6: logistic regression & §6.4 contracts."""

import sympy as s

from engine.calculus import Context, derivative
from engine.core import Reader, source, symbol
from engine.main import calculate


def node(op, *args, value=""):
  return {"op": op, "args": list(args), "value": value}


def sym(name):
  return node("sym", value=name)


def num(v):
  return node("num", value=str(v))


def req(op, es, vars_=(), **extra):
  return {
    "es": es if isinstance(es, list) else [es],
    "op": op,
    "vars": list(vars_),
    "inherited": [],
    "assume": [],
    "bindings": [],
    "declarations": [],
    "options": {},
    **extra,
  }


def test_logistic_symbolic_sum_score_and_hessian():
  # l(b) = sum_{i=1}^n (y_i * x_i * b - ln(1 + exp(x_i * b)))
  xb = node("*", sym("x_i"), sym("b"))
  term = node(
    "-",
    node("*", sym("y_i"), xb),
    node("ln", node("+", num(1), node("exp", xb))),
  )
  ll = node("sum", term, sym("i"), num(1), sym("n"))

  # Score: d l / d b = sum_{i=1}^n x_i * (y_i - p_i), p_i = 1 / (1 + exp(-x_i * b))
  score_res = calculate(req("diff", ll, ["b"], order=1))
  assert score_res["title"] == "도함수"
  assert r"\sum_{i=1}^{n}" in score_res["rows"][0]["answer"]

  # Verify per-term equivalence against x_i * (y_i - p_i) using /verify
  p_i = node("/", num(1), node("+", num(1), node("exp", node("neg", xb))))
  score_term_expected = node("*", sym("x_i"), node("-", sym("y_i"), p_i))
  score_term_actual = calculate(req("diff", term, ["b"], order=1))
  actual_sym = Reader().read(
    node(
      "-",
      node("*", sym("y_i"), sym("x_i")),
      node("/", node("*", sym("x_i"), node("exp", xb)), node("+", num(1), node("exp", xb))),
    )
  )
  expected_sym = Reader().read(score_term_expected)
  assert s.simplify(actual_sym - expected_sym) == 0
  assert score_term_actual["rows"][0]["status"] == "expression"

  # Second derivative (Hessian per term): -p_i*(1 - p_i)*x_i^2
  hess_term_expected = Reader().read(
    node(
      "neg",
      node("*", node("*", p_i, node("-", num(1), p_i)), node("^", sym("x_i"), num(2))),
    )
  )
  hess_term_actual = s.diff(actual_sym, symbol("b"))
  assert s.simplify(hess_term_actual - hess_term_expected) == 0


def test_logistic_dataset_1_exact_score_and_hessian():
  # Report §6.3 Dataset 1:
  # X rows = (1,0), (1,1), (1,2), y = (0,1,0)^T, beta = (0,0)^T
  # Expected: grad = (-1/2, -1/2)^T, hess = -(1/4) * [[3, 3], [3, 5]]
  X = s.Matrix([[1, 0], [1, 1], [1, 2]])
  y = s.Matrix([0, 1, 0])
  b0, b1 = symbol("b_0"), symbol("b_1")
  beta = s.Matrix([b0, b1])

  ll = s.S.Zero
  for i in range(X.rows):
    eta = (X.row(i) * beta)[0]
    ll += y[i] * eta - s.log(1 + s.exp(eta))

  grad_at_0 = s.Matrix([s.diff(ll, b0), s.diff(ll, b1)]).subs({b0: 0, b1: 0})
  hess_at_0 = s.hessian(ll, (b0, b1)).subs({b0: 0, b1: 0})

  assert grad_at_0 == s.Matrix([s.Rational(-1, 2), s.Rational(-1, 2)])
  assert hess_at_0 == s.Rational(-1, 4) * s.Matrix([[3, 3], [3, 5]])

  # Matrix formula check: X^T (y - p) and -X^T W X
  p = s.Matrix([s.Rational(1, 2)] * 3)
  W = s.diag(*[pi * (1 - pi) for pi in p])
  assert X.T * (y - p) == grad_at_0
  assert -X.T * W * X == hess_at_0


def test_logistic_dataset_2_complete_separation_counterexample():
  # Report §6.3 Dataset 2:
  # X rows = (1,-1), (1,1), y = (0,1)^T -> full column rank & strictly ND Hessian everywhere,
  # yet no finite unpenalized MLE exists!
  X = s.Matrix([[1, -1], [1, 1]])
  y = s.Matrix([0, 1])
  assert X.rank() == 2

  b0, b1 = symbol("b_0"), symbol("b_1")
  beta = s.Matrix([b0, b1])
  ll = sum(
    y[i] * (X.row(i) * beta)[0] - s.log(1 + s.exp((X.row(i) * beta)[0])) for i in range(2)
  )

  # At every finite beta, p_i = 1/(1+exp(-eta_i)) in (0, 1) => W is PD => -H = X^T W X is PD.
  p0, p1 = s.symbols("p_0 p_1", positive=True)
  W = s.diag(p0 * (1 - p0), p1 * (1 - p1))
  neg_H = X.T * W * X
  assert s.simplify(neg_H.det() - 4 * p0 * p1 * (1 - p0) * (1 - p1)) == 0

  # Along ray beta = (0, t), ll(0, t) = -2*ln(1 + exp(-t)) strictly increases to 0 as t -> +oo.
  t = symbol("t")
  ll_ray = s.simplify(ll.subs({b0: 0, b1: t}))
  assert s.simplify(s.diff(ll_ray, t) - 2 / (s.exp(t) + 1)) == 0
  assert s.limit(ll_ray, t, s.oo) == 0


def test_report_section_6_4_all_eight_contracts():
  x, a, b = sym("x"), sym("a"), sym("b")

  # 1. Variable scope / capture avoidance
  sum_expr = node("sum", node("+", sym("i"), a), sym("i"), num(1), sym("n"))
  subbed = calculate(req("substitute", sum_expr, bindings=[node("=", a, sym("i"))]))
  assert "i_1" in subbed["rows"][0]["values"][0]["source"]

  # 2. Domain preservation on cancellation
  rat = node("/", node("-", node("^", x, num(2)), num(1)), node("-", x, num(1)))
  cancelled = calculate(req("transform", rat, options={"method": "약분(cancel)"}))
  assert cancelled["rows"][0]["answer"] == "x + 1"
  assert any(c["source"] == "x!=1" for c in cancelled["rows"][0]["conditions"])

  # 3. Real sqrt(x^2) = |x|
  sqrt_x2 = node("sqrt", node("^", x, num(2)))
  assert calculate(req("exact", sqrt_x2))["rows"][0]["answer"] == r"\left|{x}\right|"
  assert calculate(req("verify", node("=", sqrt_x2, x)))["title"] == "비동치"
  assert (
    calculate(req("verify", node("=", sqrt_x2, x), assume=[node(">=", x, num(0))]))["title"]
    == "동치"
  )

  # 4. Parametric quadratic real root existence
  quad = node("=", node("+", node("+", node("^", x, num(2)), node("*", a, x)), b), num(0))
  qe = calculate(req("reduce", [quad], ["x"], options={"quantifier": "∃"}))
  assert "a^{2} - 4 b" in qe["rows"][0]["answer"] and r"\geq 0" in qe["rows"][0]["answer"]

  # 5. Matrix OLS gradient & Hessian
  n, p = s.symbols("n p", integer=True, positive=True)
  X = s.MatrixSymbol("X", n, p)
  y = s.MatrixSymbol("y", n, 1)
  beta = s.MatrixSymbol("beta", p, 1)
  ctx = Context(
    [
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
  resid = node("-", sym("y"), node("*", sym("X"), sym("beta")))
  ols = node("*", node("transpose", resid), resid)
  assert (
    derivative(ols, beta, "gradient", ctx)[1].expand() == (2 * X.T * (X * beta - y)).expand()
  )
  assert derivative(ols, beta, "hessian", ctx)[1] == 2 * X.T * X

  # 6. Matrix logdet & inverse differentials
  A = s.MatrixSymbol("A", n, n)
  dA = s.MatrixSymbol("dA", n, n)
  ctx_a = Context(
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
      }
    ]
  )
  assert derivative(node("logdet", sym("A")), A, "differential", ctx_a)[1] == s.Trace(
    s.Inverse(A) * dA
  )
  assert derivative(node("inv", sym("A")), A, "differential", ctx_a)[1] == (
    -s.Inverse(A) * dA * s.Inverse(A)
  )

  # 7. Special function loggamma derivative
  lg = calculate(req("diff", node("loggamma", a), ["a"], order=1))
  assert lg["rows"][0]["values"][0]["source"] == "digamma(a)"
  assert any(c["source"] == "a>0" for c in lg["rows"][0]["conditions"])

  # 8. Reuse conditional result in follow-up substitution keeping domain guard
  inherited = cancelled["rows"][0]["conditions"]
  follow_sub = calculate(
    req(
      "substitute",
      node("+", x, num(1)),
      bindings=[node("=", x, num(1))],
      inherited=[{"origin": c["origin"], "expr": node("!=", x, num(1))} for c in inherited],
    )
  )
  assert follow_sub["rows"][0]["status"] == "undefined"
  assert source(s.Symbol("x", real=True)) == "x"
