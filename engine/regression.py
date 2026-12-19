"""Small full-rank rational designs with classical and HC1 covariance."""

import mpmath as mp
import sympy as s

from .core import Unsupported, result, row
from .distributions import cdf, exact, inverse
from .inference import confidence_level
from .limits import endpoint
from .quadrature import real_value
from .statistics import centered, observations


def column(names, key):
  if key in names:
    return names.index(key)
  if key.isdecimal() and 1 <= int(key) <= len(names):
    return int(key) - 1
  raise Unsupported("자료의 열 이름 또는 1부터 시작하는 번호를 입력하세요.")


def fit(x, y, robust):
  n, k = x.shape
  if x.rank() < k:
    raise Unsupported("설명 열의 중복 또는 선형 종속으로 계수가 식별되지 않습니다.")
  # Every entry is rational. The inverse is also used to construct the covariance.
  bread = (x.T * x).inv()
  beta = bread * x.T * y
  fitted = x * beta
  residual = y - fitted
  sse = residual.dot(residual)
  if n == k:
    return beta, fitted, residual, sse, None
  if robust:
    scores = x.multiply_elementwise(residual * s.ones(1, k))
    covariance = s.Rational(n, n - k) * bread * scores.T * scores * bread
  else:
    covariance = sse / (n - k) * bread
  return beta, fitted, residual, sse, covariance


def regression(f, guards, sample, options):
  table, names, proof = observations(f, guards, sample, vector=False)
  if not all(v.is_Rational for v in table):
    raise Unsupported("회귀에는 정수·소수·분수 자료를 사용하세요.")
  index = column(names, options["response"]) if options.get("response") else len(names) - 1
  if options.get("predictors"):
    predictors = [column(names, v.strip()) for v in options["predictors"].split(",")]
  else:
    predictors = [i for i in range(len(names)) if i != index]
  if index in predictors or not predictors or len(set(predictors)) != len(predictors):
    raise Unsupported("반응 열과 겹치지 않는 서로 다른 설명 열을 지정하세요.")
  labels = [names[i] for i in predictors]
  x, y = table[:, predictors], table.col(index)
  intercept = options["intercept"] == "포함"
  if intercept:
    x = s.ones(x.rows, 1).row_join(x)
    labels.insert(0, "절편")
  method = options["covariance"]
  n, k = x.shape
  df = n - k
  proof.extend(
    [
      "반응 열 " + names[index] + " · 계수 순서 " + ", ".join(labels),
      "고전적 공분산은 등분산, HC1은 독립 관측과 이분산을 가정합니다. HC1은 샌드위치 공분산에 n/(n−k)를 곱합니다.",
      "귀무가설은 개별 계수 0이며 양측 t와 잔차 자유도를 사용합니다. HC1의 추론은 근사입니다.",
    ]
  )
  beta, fitted, residual, sse, covariance = fit(x, y, method == "HC1")
  proof.append("설계행렬 전치와 잔차의 곱이 0임을 확인했습니다.")
  if x.T * residual != s.zeros(k, 1):
    raise Unsupported("잔차 직교 검산에 실패했습니다.")
  rows = [
    exact("계수 · " + ", ".join(labels), beta),
    exact("잔차 제곱합 SSE", sse),
    exact("잔차 자유도", s.Integer(df)),
  ]
  centered_total = centered(y)[2]
  total = centered_total if intercept else y.dot(y)
  if total == 0:
    rows.append(row("", "상수 반응 · R² 미정의", status="undefined"))
  else:
    if not intercept:
      proof.append("절편이 없어 반응값 제곱합을 분모로 하는 비중심 R²를 보고합니다.")
      if centered_total == 0:
        proof.append("상수 반응이므로 평균 기준의 R²는 정의되지 않습니다.")
    rows.append(exact("R²" if intercept else "비중심 R²", 1 - sse / total))
  rows.extend([exact("예측값", fitted), exact("잔차", residual)])
  if covariance is None:
    rows.append(row("", "잔차 자유도 부족 · 계수 검정 불가", status="undefined"))
    return result("선형회귀 · 자유도 부족", rows, proof)
  rows.append(exact(method + " 계수 공분산", covariance))
  with mp.workdps(45):
    alpha = real_value(endpoint(options["alpha"]))
    if not mp.mpf("1e-12") <= alpha < 1:
      raise Unsupported("유의수준은 10⁻¹² 이상 1 미만으로 지정하세요.")
    critical = inverse("t", 1 - alpha / 2, mp.mpf(df))
    level = confidence_level(alpha)
    table_rows = []

    def text(value):
      return mp.nstr(value, 10)

    for i, label in enumerate(labels):
      estimate = real_value(beta[i])
      se = s.sqrt(covariance[i, i])
      rows.append(exact(label + " 표준오차", se))
      if se == 0:
        table_rows.append([label, text(estimate), "0", "미정의", "—", "—", "—"])
        proof.append("표준오차가 0인 계수는 t 검정과 구간을 제시하지 않습니다.")
        continue
      error = real_value(se)
      t = estimate / error
      prob = 2 * cdf("t", abs(t), mp.mpf(df), upper=True)
      table_rows.append(
        [
          label,
          *map(
            text,
            [
              estimate,
              error,
              t,
              prob,
              estimate - critical * error,
              estimate + critical * error,
            ],
          ),
        ]
      )
    report = {
      "headers": ["계수", "추정값", "표준오차", "t", "p값", level + " 하한", level + " 상한"],
      "rows": table_rows,
    }
  return result("선형회귀 · " + method, rows, proof, report=report)
