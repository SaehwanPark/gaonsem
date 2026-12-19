"""Finite state and action spaces with row-stochastic transition probabilities."""

import mpmath as mp
import sympy as s

from .approximations import approximate_row
from .core import Unsupported, latex, result, row, values
from .limits import endpoint
from .phase import matrix_input
from .quadrature import real_value


def backup(reward, transition, beta, previous):
  current, policy = [], []
  for i, rewards in enumerate(reward):
    q = [
      r
      + beta
      * sum(p * v for p, v in zip(transition[i * len(rewards) + a], previous, strict=True))
      for a, r in enumerate(rewards)
    ]
    best = max(q)
    current.append(best)
    choices = [str(a + 1) for a, v in enumerate(q) if best == v]
    policy.append("/".join(choices) + (" 동률" if len(choices) > 1 else ""))
  return current, ", ".join(policy)


def bellman(reward, guards, options):
  if not reward.is_Matrix:
    reward = s.Matrix([reward])
  n, m = reward.shape
  if guards or n > 8 or m > 8 or any(not r.is_Rational or abs(r) > 10**12 for r in reward):
    raise Unsupported(
      "보상은 상태별 행, 행동별 열로 8×8 이내의 유리수를 입력하세요. 크기 한도 10¹²"
    )
  transition = matrix_input(options["transition"], n * m, n).tolist()
  if any(sum(p) != 1 or any(not v.is_Rational or v < 0 for v in p) for p in transition):
    raise Unsupported("전이확률은 음이 아닌 유리수이며 각 행의 합이 1이어야 합니다.")
  beta = endpoint(options["discount"])
  finite = options["mode"] == "유한기간"
  if not beta.is_Rational or not 0 <= beta <= 1 or (not finite and beta == 1):
    raise Unsupported("할인율은 0~1의 유리수이며 무한기간은 1 미만이어야 합니다.")
  count = endpoint(options["periods" if finite else "iterations"])
  cap = 100 if finite else 2000
  if not count.is_Integer or not 1 <= count <= cap:
    raise Unsupported("기간 또는 최대 반복 횟수는 1~" + str(cap) + "의 정수입니다.")
  count = int(count)
  proof = [
    "보상 행은 상태, 열은 행동입니다. 전이 행은 상태 안에서 행동 순서이며 열은 다음 상태입니다. 정책은 상태 순으로 행동 번호를 표시합니다."
  ]
  v = [s.S.Zero] * n
  chart = {
    "labels": ["시점" if finite else "반복", *["상태 " + str(i + 1) for i in range(n)]],
    "discrete": True,
  }
  if finite:
    path = [[count, *[0] * n]]
    policy = []
    for t in reversed(range(count)):
      v, actions = backup(reward.tolist(), transition, beta, v)
      if any(int(a.q).bit_length() > 4096 for a in v):
        raise Unsupported("분모가 너무 커집니다. 기간 또는 입력 자릿수를 줄이세요.")
      path.append([t, *map(float, v)])
      policy.append(str(t) + "기 정책 · " + actions)
    chart["rows"] = path[::-1]
    proof.extend(["종료 가치 0에서 후진귀납합니다.", *policy[::-1]])
    rows = [
      row(latex(z), "상태 " + str(i + 1) + " 시작 가치", choices=values(("", z)))
      for i, z in enumerate(v)
    ]
    return result("유한기간 가치와 최적 정책", rows, proof, chart=chart)

  with mp.workdps(45):
    tol = real_value(endpoint(options["tol"]))
    if not mp.mpf("1e-24") <= tol < 1:
      raise Unsupported("목표 잔차는 10⁻²⁴ 이상 1 미만으로 지정하세요.")
    r = [list(map(real_value, rs)) for rs in reward.tolist()]
    p = [list(map(real_value, ps)) for ps in transition]
    b = real_value(beta)
    path = [[0, *[0] * n]]
    next_v, _ = backup(r, p, b, v)
    for k in range(1, count + 1):
      v = next_v
      next_v, actions = backup(r, p, b, v)
      residual = max(abs(old - new) for old, new in zip(v, next_v, strict=True))
      path.append([k, *map(float, v)])
      if residual <= tol:
        break
    chart["rows"] = path
    converged = residual <= tol
    proof.extend(
      [
        f"{k}회 · 벨만 잔차 최댓값 {mp.nstr(residual, 8)} · 목표 {mp.nstr(tol, 8)}",
        "현재 가치의 정책 · " + actions,
      ]
    )
    rows = [approximate_row("상태 " + str(i + 1) + " 가치", z) for i, z in enumerate(v)]
    return result(
      "할인 무한기간 · " + ("수렴" if converged else "반복 한도 · 미수렴"),
      rows,
      proof,
      chart=chart,
    )
