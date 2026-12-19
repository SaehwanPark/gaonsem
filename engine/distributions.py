"""Distribution functions use the survival function directly in the upper tail."""

import mpmath as mp
import sympy as s

from .approximations import approximate_row
from .core import Unsupported, latex, result, row, values
from .limits import endpoint
from .quadrature import real_value


def exact(label, z, guards=()):
  return row(latex(z), label, guards, values(("", z)))


def beta_cdf(x, a, b):
  return mp.betainc(a, b, 0, x, regularized=True)


def cdf(family, x, a, b=1, upper=False):
  if family == "정규":
    return mp.erfc((x - a) * (1 if upper else -1) / (b * mp.sqrt(2))) / 2
  if family == "t":
    tail = beta_cdf(a / (a + x * x), a / 2, mp.mpf("0.5")) / 2
    return tail if (x >= 0) == upper else 1 - tail
  if x <= 0:
    return mp.mpf(int(upper))
  if family == "지수":
    return mp.exp(-a * x) if upper else -mp.expm1(-a * x)
  if family == "카이제곱":
    return (
      mp.gammainc(a / 2, x / 2, mp.inf, regularized=True)
      if upper
      else mp.gammainc(a / 2, 0, x / 2, regularized=True)
    )
  if family == "F":
    return (
      beta_cdf(b / (b + a * x), b / 2, a / 2)
      if upper
      else beta_cdf(a * x / (b + a * x), a / 2, b / 2)
    )
  raise Unsupported("지원하지 않는 분포입니다.")


def density(family, x, a, b):
  if family == "정규":
    return mp.exp(-(((x - a) / b) ** 2) / 2) / (mp.sqrt(2 * mp.pi) * b)
  if family == "t":
    return (1 + x * x / a) ** (-(a + 1) / 2) / (mp.sqrt(a) * mp.beta(a / 2, mp.mpf("0.5")))
  if x < 0:
    return mp.mpf(0)
  if family == "지수":
    return a * mp.exp(-a * x)
  if x == 0 and a < 2:
    return mp.inf
  if family == "카이제곱":
    return (x / 2) ** (a / 2 - 1) * mp.exp(-x / 2) / (2 * mp.gamma(a / 2))
  return (
    (a / b) ** (a / 2)
    * x ** (a / 2 - 1)
    / ((1 + a * x / b) ** ((a + b) / 2) * mp.beta(a / 2, b / 2))
  )


def inverse(family, p, a, b=1):
  if p == 0:
    return -mp.inf if family in ("정규", "t") else mp.mpf(0)
  if p == 1:
    return mp.inf
  if family == "정규" and p == mp.mpf("0.5"):
    return a
  if family == "지수":
    return -mp.log1p(-p) / a
  if family == "t" and p == mp.mpf("0.5"):
    return mp.mpf(0)
  # Invert the smaller tail directly. Subtracting one from 2p can lose
  # the entire probability before an inverse error function sees it.
  lo, hi = mp.mpf(-1 if family in ("정규", "t") else 0), mp.mpf(1)
  upper = p > mp.mpf("0.5")
  target = 1 - p if upper else p

  def below(x):
    tail = cdf(family, x, a, b, upper)
    return tail > target if upper else tail < target

  for _ in range(400):
    if below(hi):
      hi *= 2
    elif not below(lo):
      lo *= 2
    else:
      break
  else:
    raise Unsupported("분위수를 포함하는 구간을 찾지 못했습니다.")
  for _ in range(600):
    mid = (lo + hi) / 2
    if below(mid):
      lo = mid
    else:
      hi = mid
    if abs(hi - lo) <= abs(hi) * mp.mpf("1e-29"):
      break
  if abs(cdf(family, hi, a, b, upper) - target) > target * mp.mpf("1e-22"):
    raise Unsupported("누적확률 역검산 오차가 큽니다. 확률 또는 자유도를 조정하세요.")
  return hi


def binomial_pmf(n, k, p):
  return s.binomial(n, k) * p**k * (1 - p) ** (n - k) if 0 <= k <= n else s.S.Zero


def discrete(family, x, opts, quantile):
  binomial = family == "이항"
  if binomial:
    n, p = endpoint(opts["trials"]), endpoint(opts["prob"])
    if not n.is_Integer or not 0 <= n <= 500 or not 0 <= p <= 1:
      raise Unsupported("이항 시행은 정수 0~500, 확률은 0~1입니다.")
    n = int(n)

    def mass(k):
      return binomial_pmf(n, k, p)
  else:
    mu = endpoint(opts["mean"])
    if not 0 <= mu <= 200:
      raise Unsupported("포아송 평균은 0~200으로 지정하세요.")

    def mass(k):
      return s.exp(-mu) * mu**k / s.factorial(k) if k >= 0 else s.S.Zero

  if quantile:
    proof = ["누적확률이 입력 확률 이상인 최소 음이 아닌 정수입니다."]
    if not binomial and x == 1 and mu != 0:
      return result(
        "포아송 분위수", [row(latex(s.oo), "유한 분위수 없음", status="limit")], proof
      )
    total = s.S.Zero
    for k in range(n + 1 if binomial else 1001):
      total += mass(k)
      if total >= x:
        return result(family + " 분위수", [exact("최소 정수", s.Integer(k))], proof)
    raise Unsupported("분위수 탐색 상한 1,000에 도달했습니다.")
  k = int(s.floor(x))
  if not binomial and k > 500:
    raise Unsupported("포아송 확률은 평가점 500까지 지원합니다.")
  m = mass(k) if x.is_integer else s.S.Zero
  total = (
    s.S.One if binomial and k >= n else s.factor(sum((mass(j) for j in range(k + 1)), s.S.Zero))
  )
  return result(
    family + " 확률",
    [
      exact("질량 P(X = x)", m),
      exact("누적 P(X ≤ x)", total),
      exact("꼬리 P(X > x)", 1 - total),
    ],
  )


def distribution(x, guards, opts):
  if guards or x.is_real is not True or x.free_symbols:
    raise Unsupported("평가점이나 확률에 실수 상수를 입력하세요.")
  family = opts["family"]
  quantile = opts["measure"] == "분위수"
  if quantile and not 0 <= x <= 1:
    raise Unsupported("누적확률은 0~1로 지정하세요.")
  if family in ("이항", "포아송"):
    return discrete(family, x, opts, quantile)
  with mp.workdps(50):
    if family == "정규":
      mean = endpoint(opts["mu"])
      a, b = real_value(mean), real_value(endpoint(opts["sd"]))
    else:
      a = real_value(endpoint(opts["rate" if family == "지수" else "df"]))
      b = real_value(endpoint(opts["df2"])) if family == "F" else mp.mpf(1)
    if (family != "정규" and a <= 0) or b <= 0:
      raise Unsupported("표준편차, 율 모수와 자유도는 양수여야 합니다.")
    v = real_value(x)
    if quantile:
      if (x != 0 and v == 0) or (x != 1 and v == 1):
        raise Unsupported("확률이 끝점과 너무 가깝습니다.")
      q = inverse(family, v, a, b)
      if not mp.isfinite(q):
        return result(
          family + " 분위수",
          [row(latex(s.oo if q > 0 else -s.oo), "경계 극한", status="limit")],
        )
      upper = v > mp.mpf("0.5")
      target = 1 - v if upper else v
      error = abs(cdf(family, q, a, b, upper) - target)
      return result(
        family + " 분위수",
        [approximate_row("분위수", q)],
        ["누적확률 역검산 절대오차 " + mp.nstr(error, 6) + " · 50자리 작업 정밀도"],
      )
    f = density(family, v, a, b)
    rows = [
      approximate_row("밀도", f)
      if mp.isfinite(f)
      else row(latex(s.oo), "오른쪽 밀도 극한", status="limit"),
      exact("점 확률 P(X = x)", s.S.Zero),
    ]
    for upper, label in [(False, "누적 P(X ≤ x)"), (True, "꼬리 P(X > x)")]:
      p = cdf(family, v, a, b, upper)
      rows.append(
        exact(label, s.S.Half)
        if (family == "정규" and s.simplify(x - mean) == 0) or (family == "t" and x == 0)
        else approximate_row(label, p)
      )
    return result(
      family + " 연속분포",
      rows,
      [
        "밀도는 단위 길이당 확률을 나타냅니다. 한 점의 확률은 0입니다. 50자리 작업 정밀도에서 계산해 15자리로 표시합니다."
      ],
    )
