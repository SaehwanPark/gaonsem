"""Exact row operations with separate exceptional parameter values."""

import sympy as s

from .core import Unsupported, checked, inline, latex, result, row, values


def require_matrix(a, limit=12):
  if not isinstance(a, s.MatrixBase) or max(a.shape) > limit:
    raise Unsupported(f"각 변이 {limit} 이하인 성분 행렬을 입력하세요.")


def eliminate(a):
  m = a.as_mutable()
  pivots, log = [], []
  exceptions = set()
  for c in range(m.cols):
    r = len(pivots)
    candidates = [i for i in range(r, m.rows) if m[i, c].is_zero is not True]
    if not candidates:
      continue
    p = min(candidates, key=lambda i: m[i, c].is_zero is None)
    if p != r:
      m.row_swap(p, r)
      log.append(f"{r + 1}행과 {p + 1}행 교환")
    pivot = s.cancel(m[r, c])
    if pivot.is_zero is None:
      if len(pivot.free_symbols) != 1:
        raise Unsupported("피벗의 0 여부를 판정할 수 없습니다.")
      x = next(iter(pivot.free_symbols))
      roots = s.solveset(pivot, x, domain=s.S.Reals)
      if roots is not s.EmptySet and not isinstance(roots, s.FiniteSet):
        raise Unsupported("예외 피벗의 유한 분기를 확인할 수 없습니다.")
      exceptions.update(roots)
    if pivot != 1:
      m[r, :] = (m[r, :] / pivot).applyfunc(s.cancel)
      log.append(f"{r + 1}행을 " + inline(pivot) + "로 나눔")
    for j in range(m.rows):
      if j != r and m[j, c] != 0:
        scale = m[j, c]
        m[j, :] = (m[j, :] - scale * m[r, :]).applyfunc(s.cancel)
        log.append(f"{j + 1}행에서 {r + 1}행의 " + inline(scale) + "배를 뺌")
    pivots.append(c)
  return m, pivots, log, exceptions


def cases(a, guards):
  require_matrix(a)
  if len(a.free_symbols) > 1:
    raise Unsupported("기호 매개변수 한 개까지 분기할 수 있습니다.")
  m, pivots, log, roots = eliminate(a)
  generic = list(guards)
  if roots:
    x = next(iter(a.free_symbols))
    for v in sorted(roots, key=s.default_sort_key):
      generic.append(("branch", s.Ne(x, v)))
      tests = checked(guards, {x: v})
      if isinstance(tests, dict):
        continue
      special = a.subs(x, v)
      reduced, cols, steps, _ = eliminate(special)
      yield special, reduced, cols, steps, [*tests[0], ("branch", s.Eq(x, v))]
  yield a, m, pivots, log, generic


def matrix_report(matrix, guards):
  rows, proof = [], []
  for a, m, pivots, steps, tests in cases(matrix, guards):
    rank = s.Integer(len(pivots))
    label = (
      "랭크 " + str(rank) + " · 피벗 열 " + (", ".join(str(i + 1) for i in pivots) or "없음")
    )
    proof.append("분기 " + str(len(rows) + 1) + " · " + label)
    proof.extend(f"{len(rows) + 1}번 분기 {i + 1}단계 · {step}" for i, step in enumerate(steps))
    choices = [("R", m), ("r", rank)]
    answer = "R=" + latex(m)
    if a.rows == a.cols:
      d = s.factor(a.det())
      choices.append((r"\det A", d))
      answer += r",\quad\det A=" + latex(d)
      if rank == a.cols:
        inv = a.inv()
        if (a * inv - s.eye(rank)).applyfunc(s.simplify) != s.zeros(rank):
          raise Unsupported("역행렬 검산 미확인")
        answer += r",\quad A^{-1}=" + latex(inv)
        choices.append(("A^{-1}", inv))
        proof.append("원행렬과 역행렬의 곱이 단위행렬입니다.")
      else:
        label += " · 역행렬 없음"
    else:
      label += " · 정방행렬에서만 역행렬 제공"
    rows.append(row(answer, label, tests, values(*choices)))
  return result("기약 행 사다리꼴과 가역성", rows, proof)


def bases(a, m, pivots):
  free = [j for j in range(a.cols) if j not in pivots]
  null = s.zeros(a.cols, len(free))
  for i, j in enumerate(free):
    null[j, i] = 1
    for r, p in enumerate(pivots):
      null[p, i] = -m[r, j]
  return null, a[:, pivots], m[: len(pivots), :]


def basis_report(matrix, guards):
  rows, proof = [], []
  for a, m, cols, _, tests in cases(matrix, guards):
    null, column, space = bases(a, m, cols)
    if (a * null).applyfunc(s.simplify) != s.zeros(a.rows, null.cols):
      raise Unsupported("영공간 검산 미확인")
    proof.append(
      "자유 열마다 단위 좌표를 주어 독립인 영공간 기저를 구성하고 AV=0을 확인했습니다."
    )
    proof.append(f"랭크 {len(cols)} + 영공간 차원 {null.cols} = 열 수 {a.cols}")
    indices = ", ".join(str(j + 1) for j in cols) or "없음"
    for title, name, v, size in [
      ("영공간 · 열벡터", "V", null, null.cols),
      ("열공간 · 원래 열 " + indices, "B", column, len(cols)),
      ("행공간 · 행벡터", "R", space, len(cols)),
    ]:
      rows.append(
        row(
          latex(v) if size else r"\varnothing",
          title + " · 차원 " + str(size) + ("" if size else " · 빈 기저, 영벡터만 포함"),
          tests,
          values((name, v)) if size else [],
        )
      )
  return result("공간별 기저", rows, proof)


def eigen_report(a, guards, complex_mode=False):
  require_matrix(a, 6)
  if a.rows != a.cols or a.free_symbols:
    raise Unsupported("기호에 값을 지정한 정방행렬을 입력하세요.")
  z = s.Symbol("t")
  polynomial = s.factor(a.charpoly(z).as_expr())
  rows = [row(latex(polynomial), "특성다항식", guards, values(("p", polynomial)))]
  proof = ["각 고유벡터 v에 대해 Av − λv의 잔차를 정확식으로 비교합니다."]
  orthogonal = all(v.is_real for v in a) and a == a.T
  vectors = []
  diagonal = []
  pairs = a.eigenvects()
  if sum(m for _, m, _ in pairs) != a.cols:
    return result(
      "대각화 미확인", rows + [row("", "일부 고유값 미확인", status="unresolved")], proof
    )
  for eigenvalue, multiplicity, basis in pairs:
    if orthogonal:
      basis = s.GramSchmidt(basis, orthonormal=True)
    v = s.Matrix.hstack(*basis)
    residual = (a * v - eigenvalue * v).applyfunc(s.simplify)
    if residual != s.zeros(*v.shape):
      return result(
        "대각화 미확인",
        rows + [row(latex(residual), "잔차 미확인", status="unresolved")],
        proof,
      )
    label = f"대수적 중복도 {multiplicity} · 기하적 중복도 {len(basis)} · 잔차 0"
    if not complex_mode and eigenvalue.is_real is not True:
      rows.append(row(latex(eigenvalue), label + " · 복소수에서만 제공", guards))
      continue
    rows.append(
      row(
        r"\lambda=" + latex(eigenvalue) + r",\quad V=" + latex(v),
        label,
        guards,
        values((r"\lambda", eigenvalue), ("V", v)),
      )
    )
    vectors.extend(basis)
    diagonal.extend([eigenvalue] * len(basis))
  field = "복소수" if complex_mode else "실수"
  if len(vectors) != a.rows:
    return result(
      field + " 대각화 불가", rows, proof + ["선택한 범위에서 독립인 고유벡터 수가 부족합니다."]
    )
  p = s.Matrix.hstack(*vectors)
  d = s.diag(*diagonal)
  if (a * p - p * d).applyfunc(s.simplify) != s.zeros(*a.shape) or p.rank() != a.rows:
    raise Unsupported("AP=PD 또는 독립성 검산 미확인")
  proof.append("AP=PD · 변환행렬의 열이 선형독립입니다.")
  if orthogonal:
    if (p.T * p).applyfunc(s.simplify) != s.eye(a.rows):
      raise Unsupported("직교성 미확인")
    proof.append("실대칭행렬 · PᵀP=I 확인")
  rows.append(
    row("P=" + latex(p) + r",\quad D=" + latex(d), "대각화", guards, values(("P", p), ("D", d)))
  )
  return result(field + " 대각화 가능", rows, proof)
