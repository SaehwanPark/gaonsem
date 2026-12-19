import sympy as s

from engine.field import make_grid


def test_poles_between_nodes_survive_squares_absolute_values_and_changes_of_scale():
  x, y = xs = s.symbols("x y", real=True)
  gap = x - y - s.Rational(1, 40)
  n = 32
  # The line lies strictly between nodes in each of these squares.
  expected = {j * n + i for j in range(n) for i in range(n) if i - j in (0, 1)}
  for den in [gap**2, s.Abs(gap), gap * (gap - s.Rational(1, 1000)), gap / 10**25]:
    field = make_grid(xs, [-2, 2, -2, 2], n, 1 / den, [0], [], [("domain", s.Ne(den, 0))], [])
    assert set(field["blocked"]) == expected
    assert all(v is not None for line in field["heights"] for v in line)
    assert not field["layers"][0]["segments"]


def test_unit_circle_triangle_and_pole_gap():
  x, y = xs = s.symbols("x y", real=True)
  span = [-2, 2, -2, 2]
  n = 48
  r = make_grid(xs, span, n, x * x + y * y, [1], [x >= 0, y > 0, x + y <= 1], [], [])
  segments = r["layers"][-1]["segments"]
  assert len(segments) > 60
  for a, b, c, d in segments:
    assert abs(a * a + b * b - 1) < 0.004 and abs(c * c + d * d - 1) < 0.004
  area = 0
  for poly in r["region"]:
    area += (
      sum(a * d - b * c for (a, b), (c, d) in zip(poly, poly[1:] + poly[:1], strict=True)) / 2
    )
  assert abs(area - 0.5) < 1e-10 and r["layers"][1]["kind"] == "open"
  both = make_grid(xs, span, n, s.S.Zero, [], [s.Ne(x, y)], [], [])
  assert len(both["region"]) == n * n and both["layers"][0]["kind"] == "open"
  r = make_grid(xs, span, n, 1 / (x - y), [0], [], [("domain", s.Ne(x - y, 0))], [])
  assert r["blocked"] and not r["layers"][0]["segments"]
  r = make_grid(
    xs,
    span,
    n,
    1 / (x - y - s.Rational(1, 40)),
    [0],
    [],
    [("domain", s.Ne(x - y - s.Rational(1, 40), 0))],
    [],
  )
  assert r["blocked"] and not r["layers"][0]["segments"]


def test_surface_hemisphere_and_section():
  x, y = xs = s.symbols("x y", real=True)
  span = [-2, 2, -2, 2]
  n = 40
  r = make_grid(xs, span, n, x * x + y * y, [1], [], [], [])
  assert r["heights"][20][20] == 0 and r["heights"][20][30] == 1
  assert any(abs(a - 1) < 1e-9 and abs(b) < 1e-9 for a, b, _, _ in r["layers"][0]["segments"])
  disk = 1 - x * x - y * y
  r = make_grid(xs, span, n, s.sqrt(disk), [1], [], [("domain", disk >= 0)], [])
  assert r["heights"][20][20] == 1 and r["heights"][20][39] is None
  assert r["blocked"]
