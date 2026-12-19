"""Local linearization and forward trajectories for planar autonomous systems."""

import mpmath as mp
import sympy as s

from .core import Reader, Unsupported, inline, latex, result, row, values
from .ivp import system, trajectory
from .limits import endpoint
from .quadrature import compile_real


def matrix_input(node, rows=None, cols=None):
  reader = Reader()
  m = reader.read(node)
  if (
    not m.is_Matrix
    or m.free_symbols
    or reader.guards
    or (rows and m.rows != rows)
    or (cols and m.cols != cols)
    or not all(v.is_real is True for v in m)
  ):
    raise Unsupported("실수 행렬의 크기와 성분을 확인하세요.")
  return m


def axis_range(node):
  a, b, c, d = map(float, matrix_input(node, 2, 2))
  if not (a < b and c < d and max(map(abs, [a, b, c, d])) <= 1e9):
    raise Unsupported("두 축의 범위를 작은 값부터 입력하세요.")
  return [a, b, c, d]


def classify(matrix, discrete=False):
  eigen = list(matrix.eigenvals(multiple=True))
  signs = [s.simplify(s.Abs(v) - 1 if discrete else s.re(v)) for v in eigen]
  if all(v.is_negative for v in signs):
    return "국소 점근 안정", eigen
  if any(v.is_positive for v in signs):
    if any(v.is_negative for v in signs):
      return "안장점 · 불안정", eigen
    return "불안정", eigen
  return "선형화만으로 안정성 미확인", eigen


def phase(data):
  t, xs, fs = system(data)
  opts = data["options"]
  if any(f.free_symbols - set(xs) for f in fs):
    raise Unsupported("시간이나 매개변수가 남지 않은 자율계를 입력하세요.")
  if "equilibrium" in opts:
    point = matrix_input(opts["equilibrium"], 2, 1)
  else:
    candidates = [
      s.Matrix([d[x] for x in xs])
      for d in s.solve(fs, xs, dict=True)
      if all(x in d and d[x].is_real and not d[x].free_symbols for x in xs)
    ]
    if len(candidates) != 1:
      raise Unsupported("평형점을 하나로 특정하지 못했습니다. 열벡터로 지정하세요.")
    point = candidates[0]
  at = dict(zip(xs, point, strict=True))
  residual = s.Matrix(fs).subs(at).applyfunc(s.simplify)
  if residual != s.zeros(2, 1):
    return result("평형점 아님", [row(latex(residual), "방정식 잔차", status="inapplicable")])
  jac = s.Matrix(fs).jacobian(xs).subs(at)
  title, eigen = classify(jac)
  proof = [
    "연속시간 고유값의 실수부로 국소 판정합니다. 실수부가 0이면 고차항 확인이 필요합니다.",
    "빈 점에서 시작하여 화살표 방향으로 시간이 진행합니다.",
  ]
  a, b, c, d = axis_range(opts["bounds"])
  starts = matrix_input(opts["paths"], 2)
  duration = endpoint(opts["duration"])
  if starts.cols > 8 or not 0 < duration <= 100:
    raise Unsupported("초기점은 8개까지, 시간은 0 초과 100 이하로 입력하세요.")
  arrows = []
  curves = []
  with mp.workdps(24):
    funcs = [compile_real(f, xs) for f in fs]
    for i in range(13):
      for j in range(13):
        z = [a + (b - a) * (i + 0.5) / 13, c + (d - c) * (j + 0.5) / 13]
        try:
          vector = [float(fn(z)) for fn in funcs]
          if any(vector) and all(abs(v) < 1e100 for v in vector):
            arrows.append([*z, *vector])
        except (ArithmeticError, TypeError, ValueError):
          continue
    for i in range(starts.cols):
      points, why, _ = trajectory(fs, t, xs, starts[:, i], s.S.Zero, duration, 120, 1e-8)
      label = f"{i + 1} · {tuple(points[0][1:])}"
      curves.append({"points": [p[1:] for p in points], "label": label})
      proof.append(label + " → " + why + " · 마지막 시각 " + str(points[-1][0]))
  proof.append("평형점 " + inline(point) + " · 잔차 0")
  return result(
    title,
    [
      row(
        "J=" + latex(jac) + r",\quad \lambda=" + latex(s.Tuple(*eigen)),
        "선형화",
        choices=values(("J", jac)),
      )
    ],
    proof,
    plane={
      "axes": list(map(str, xs)),
      "range": [a, b, c, d],
      "arrows": arrows,
      "points": [list(map(float, point))],
      "curves": curves,
    },
  )
