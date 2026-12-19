"""t procedures and exact binomial tails with direction-matched intervals."""

import mpmath as mp
import sympy as s

from .approximations import approximate_row
from .core import Unsupported, inline, result, row
from .distributions import beta_cdf, binomial_pmf, cdf, exact, inverse
from .limits import endpoint
from .phase import matrix_input
from .quadrature import real_value
from .statistics import centered, observations


def beta_quantile(prob, a, b):
  lo, hi = mp.mpf(0), mp.mpf(1)
  for _ in range(120):
    mid = (lo + hi) / 2
    if beta_cdf(mid, a, b) < prob:
      lo = mid
    else:
      hi = mid
  return (lo + hi) / 2


def confidence_level(alpha):
  # Only remove a trailing decimal part. A zero in an exponent is significant.
  return mp.nstr((1 - alpha) * 100, 15).removesuffix(".0") + "%"


def interval(lo, hi, alpha):
  label = confidence_level(alpha) + " 신뢰구간 "
  return [
    approximate_row(label + "하한", lo)
    if mp.isfinite(lo)
    else row(r"-\infty", label + "하한", status="limit"),
    approximate_row(label + "상한", hi)
    if mp.isfinite(hi)
    else row(r"\infty", label + "상한", status="limit"),
  ]


def binomial_test(f, guards, sample, options, alpha, alt):
  p = endpoint(options["p0"])
  if not p.is_Rational or not 0 <= p <= 1:
    raise Unsupported("귀무 비율은 0~1의 유리수로 지정하세요.")
  if f.is_Matrix:
    data, _, proof = observations(f, guards, sample, max_columns=1)
    if any(x not in (0, 1) for x in data):
      raise Unsupported("0과 1의 관측 열 또는 성공 횟수 하나를 입력하세요.")
    k, n = sum(data), len(data)
  else:
    k, n = f, endpoint(options["trials"])
    proof = []
    if guards or not k.is_Integer or not n.is_Integer or not 0 <= k <= n or not 1 <= n <= 500:
      raise Unsupported("시행 수 1~500, 성공 횟수 0~시행 수 사이의 정수를 입력하세요.")
  k, n = int(k), int(n)
  masses = [binomial_pmf(n, i, p) for i in range(n + 1)]
  prob = (
    sum(masses[: k + 1])
    if alt == "좌측"
    else sum(masses[k:])
    if alt == "우측"
    else sum(q for q in masses if q <= masses[k])
  )
  tail = alpha / (2 if alt == "양측" else 1)
  lo = mp.mpf(0) if k == 0 or alt == "좌측" else beta_quantile(tail, k, n - k + 1)
  hi = mp.mpf(1) if k == n or alt == "우측" else beta_quantile(1 - tail, k + 1, n - k)
  proof.extend(
    [
      "서로 독립이며 성공확률이 같은 베르누이 시행을 가정합니다.",
      f"{n}회 시행 · 정확 이항 검정의 양측 p값은 관측 질량 이하의 질량 합입니다. Clopper–Pearson 구간을 사용합니다.",
    ]
  )
  return (
    "성공확률",
    p,
    prob,
    [
      exact("성공 횟수", s.Integer(k)),
      exact("관측 비율", s.Rational(k, n)),
      exact("p값", prob),
      *interval(lo, hi, alpha),
    ],
    proof,
  )


def mean_variance(data):
  if len(data) < 2:
    raise Unsupported("표본마다 관측치가 2개 이상 필요합니다.")
  mean, _, ss = centered(data)
  if ss == 0:
    raise Unsupported("표본분산이 0이므로 t 통계량을 정의할 수 없습니다.")
  return mean, ss / (len(data) - 1) / len(data)


def t_test(f, guards, sample, options, alpha, alt):
  method = options["method"]
  matrix, names, proof = observations(f, guards, sample, max_columns=2)
  first = matrix.col(0)
  param = "평균"
  if method == "한 표본 t":
    if matrix.cols != 1:
      raise Unsupported("한 표본 검정에는 열 하나를 선택하세요.")
    estimate, variance = mean_variance(first)
    df = s.Integer(len(first) - 1)
  else:
    param = "평균 차 (첫째 − 둘째)"
    if matrix.cols == 2 and "other" not in options:
      second = matrix.col(1)
    elif matrix.cols == 1 and "other" in options:
      second = observations(matrix_input(options["other"]), [], max_columns=1)[0]
    else:
      raise Unsupported("두 열을 입력하거나 둘째 표본을 지정하세요.")
    if method == "대응표본 t":
      if len(first) != len(second):
        raise Unsupported("대응표본의 행 수를 맞추세요.")
      estimate, variance = mean_variance(first - second)
      df = s.Integer(len(first) - 1)
      proof.append("같은 행의 차이를 사용합니다. 서로 다른 쌍의 차이는 독립이라고 가정합니다.")
    else:
      u, v = mean_variance(first)
      w, z = mean_variance(second)
      estimate, variance = u - w, v + z
      df = s.simplify(variance**2 / (v**2 / (len(first) - 1) + z**2 / (len(second) - 1)))
      proof.append(
        f"독립 표본 {len(first)}행과 {len(second)}행 · 이분산을 허용하는 Welch–Satterthwaite 자유도"
      )
  null = endpoint(options["null"])
  se = s.sqrt(variance)
  t = s.simplify((estimate - null) / se)
  degree = real_value(df)
  z = real_value(t)
  prob = (
    2 * cdf("t", abs(z), degree, upper=True)
    if alt == "양측"
    else cdf("t", z, degree, upper=alt == "우측")
  )
  critical = inverse("t", 1 - alpha / (2 if alt == "양측" else 1), degree)
  mu = real_value(estimate)
  width = critical * real_value(se)
  lo = -mp.inf if alt == "좌측" else mu - width
  hi = mp.inf if alt == "우측" else mu + width
  proof.extend(
    [
      "자료 열 · " + ", ".join(names),
      "독립 표집과 모집단의 정규성 또는 충분히 큰 표본이 필요합니다. 대응표본에서는 차이에 적용합니다.",
      "양측 p값은 |t| 이상 양쪽 꼬리확률의 합입니다. 같은 자유도의 t 임계값으로 신뢰구간을 계산합니다.",
    ]
  )
  return (
    param,
    null,
    prob,
    [
      exact("추정값", estimate),
      exact("표준오차", se),
      exact("검정통계량 t", t),
      exact("자유도", df),
      approximate_row("p값", prob),
      *interval(lo, hi, alpha),
    ],
    proof,
  )


def hypothesis(f, guards, sample, options):
  with mp.workdps(45):
    exact_alpha = endpoint(options["alpha"])
    alpha = real_value(exact_alpha)
    if not mp.mpf("1e-12") <= alpha < 1:
      raise Unsupported("유의수준은 10⁻¹² 이상 1 미만으로 지정하세요.")
    alt = options["alt"]
    method = options["method"]
    solve = binomial_test if method == "정확 이항" else t_test
    param, null, p, answers, proof = solve(f, guards, sample, options, alpha, alt)
    direction = {"좌측": "<", "양측": "≠", "우측": ">"}[alt]
    alpha_text = mp.nstr(alpha, 15)
    if mp.mpf(alpha_text) == 1:
      alpha_text = inline(exact_alpha)
    test = (
      f"귀무가설 · {param} = "
      + inline(null)
      + f" / 대립가설 · {param} {direction} "
      + inline(null)
      + " · 유의수준 "
      + alpha_text
    )
    threshold = exact_alpha if method == "정확 이항" else alpha
    decision = "귀무가설 기각" if p <= threshold else "귀무가설 비기각"
    return result(
      method + " · " + alt + " · " + decision,
      answers,
      [
        test,
        *proof,
        "p값이 유의수준 이하이면 기각합니다. 비기각만으로 귀무가설이 참이라고 결론 내릴 수 없습니다.",
      ],
    )
