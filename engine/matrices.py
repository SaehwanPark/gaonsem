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
