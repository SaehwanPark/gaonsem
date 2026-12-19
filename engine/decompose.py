"""Real matrix factors, reconstruction and right-hand-side diagnostics."""

import sympy as s

from .core import Reader, Unsupported, inline, latex, result, row, values
from .matrices import require_matrix


def inputs(a, options):
  require_matrix(a)
  if a.free_symbols or not all(v.is_real for v in a):
    raise Unsupported("실수 상수 행렬을 입력하세요.")
  if "rhs" not in options:
    return None
  reader = Reader()
  b = reader.read(options["rhs"])
  if (
    not b.is_Matrix
    or b.shape != (a.rows, 1)
    or reader.guards
    or b.free_symbols
    or not all(v.is_real for v in b)
  ):
    raise Unsupported("우변에 행 수와 같은 길이의 실수 열벡터를 입력하세요.")
  return b


def decompose(a, guards, options):
  b = inputs(a, options)
  rank = a.rank()
  proof = [f"랭크 {rank} · 정확한 식으로 잔차를 계산했습니다."]
  if options["factorization"] == "LU":
    if a.rows != a.cols:
      raise Unsupported("LU에는 정방행렬을 입력하세요. 직사각형은 QR을 선택하세요.")
    l, u, swaps = a.LUdecomposition()
    p = s.eye(a.rows).permuteFwd(swaps)
    factors = [("P", p), ("L", l), ("U", u)]
    error = p * a - l * u
    proof.append("PA=LU · 교환한 행 " + str([(i + 1, j + 1) for i, j in swaps]))
  else:
    if rank == 0:
      return result(
        "랭크 부족", [row("", "랭크 0 · 독립인 열 없음", guards, status="undecided")], proof
      )
    q, r = a.QRdecomposition()
    factors = [("Q", q), ("R", r)]
    error = q * r - a
    orth = (q.T * q - s.eye(rank)).applyfunc(s.simplify)
    if orth != s.zeros(rank):
      raise Unsupported("직교성 검산 미확인")
    proof.append("축소 QR · QᵀQ=I 확인")
  if error.applyfunc(s.simplify) != s.zeros(*a.shape):
    raise Unsupported("분해의 재구성 오차를 확인할 수 없습니다.")
  proof.append("재구성 오차 0")
  rows = [row(name + "=" + latex(v), name, guards, values((name, v))) for name, v in factors]
  if rank < a.cols:
    return result("랭크 부족 · 유일해 미보장", rows, proof)
  if b is not None:
    solution = (
      a.LUsolve(b) if options["factorization"] == "LU" else r.upper_triangular_solve(q.T * b)
    )
    residual = (a * solution - b).applyfunc(s.simplify)
    if (a.T * residual).applyfunc(s.simplify) != s.zeros(a.cols, 1):
      raise Unsupported("정상방정식 미확인")
    proof.append("Aᵀ(Ax−b)=0 · 잔차 노름 " + inline(residual.norm()))
    rows.append(row(latex(solution), "유일한 최소제곱해", guards, values(("x", solution))))
    rows.append(row(latex(residual), "잔차 Ax−b", guards, values(("r", residual))))
  return result(options["factorization"] + " 분해", rows, proof)


def svd_report(a, guards, options):
  import mpmath as mp

  from .approximations import approximate_row
  from .limits import endpoint
  from .quadrature import real_value

  b = inputs(a, options)
  threshold = endpoint(options["cutoff"])
  if not s.Rational(1, 10**40) <= threshold < 1:
    raise Unsupported("상대 절단 기준은 10⁻⁴⁰ 이상 1 미만으로 지정하세요.")
  with mp.workdps(60):
    matrix = mp.matrix([[real_value(x) for x in r] for r in a.tolist()])
    u, d, vt = mp.svd_r(matrix)
    cutoff = d[0] * real_value(threshold)
    kept = [v > cutoff for v in d]
    rank = sum(kept)
    sigma = mp.diag(d)
    pinv = vt.T * mp.diag([1 / v if keep else 0 for v, keep in zip(d, kept, strict=True)]) * u.T
    error = mp.norm(u * sigma * vt - matrix)
    orth = max(mp.norm(u.T * u - mp.eye(len(d))), mp.norm(vt * vt.T - mp.eye(len(d))))
    residual = mp.norm(matrix * pinv * matrix - matrix)
    proof = [
      f"60자리 작업 정밀도 · 상대 기준 {threshold} · 절단값 {mp.nstr(cutoff, 8)}",
      "프로베니우스 노름 · 재구성 오차 "
      + mp.nstr(error, 6)
      + " · 직교성 오차 "
      + mp.nstr(orth, 6),
      "AA⁺A−A 잔차 " + mp.nstr(residual, 6) + " · 절단된 방향은 역수 계산에서 제외합니다.",
    ]
    rows = [approximate_row("특이값", d, guards)]
    if rank == len(d):
      rows.append(approximate_row("2-노름 조건수", d[0] / d[len(d) - 1], guards))
    else:
      rows.append(row(r"\infty", "절단 기준에서 특이 · 수치 조건수", guards))
    for name, value in [("U", u), ("Σ", sigma), ("Vᵀ", vt), ("의사역행렬", pinv)]:
      rows.append(approximate_row(name, value, guards))
    if b is not None:
      rhs = mp.matrix([real_value(v) for v in b])
      solution = pinv * rhs
      rows.append(approximate_row("절단 모형 최소노름해", solution, guards))
      rows.append(approximate_row("원식 잔차", matrix * solution - rhs, guards))
    return result(f"축소 SVD · 수치 랭크 {rank}", rows, proof)
