"""Targeted symbolic rewrites, AST-path subexpression transforms, and equivalence checks."""

import sympy as s

from .core import (
  Reader,
  Unsupported,
  assumptions,
  has_inert,
  inline,
  invalid,
  latex,
  result,
  row,
  values,
)


def _with_positive_guards(expr, guards, fn):
  """Run log rewrite using positive temporaries ONLY for symbols proven > 0 by guards."""
  positives = {}
  for _, test in guards:
    if (
      isinstance(test, s.StrictGreaterThan) and test.rhs == 0 and isinstance(test.lhs, s.Symbol)
    ):
      positives[test.lhs] = s.Dummy(test.lhs.name, positive=True)
    elif (
      isinstance(test, s.StrictLessThan) and test.lhs == 0 and isinstance(test.rhs, s.Symbol)
    ):
      positives[test.rhs] = s.Dummy(test.rhs.name, positive=True)
  if not positives:
    return fn(expr)
  rev = {d: sym for sym, d in positives.items()}
  return fn(expr.xreplace(positives)).xreplace(rev)


def _apply_method(expr, method, target, power, guards, proof):
  """Apply a single targeted rewrite while preserving domain assumptions."""
  asm = assumptions(guards) if guards else s.S.true
  if method == "정리(collect)":
    if target is None:
      raise Unsupported("정리할 변수나 항을 입력하세요.")
    out = s.collect(expr, target)
    proof.append(inline(target) + " 기준으로 동류항을 정리했습니다.")
    return out
  if method == "계수 추출(coeff)":
    if target is None:
      raise Unsupported("계수를 추출할 변수를 입력하세요.")
    deg = int(power) if power is not None else 1
    out = s.expand(expr).coeff(target, deg)
    proof.append(inline(target) + "의 " + str(deg) + "차 계수를 추출했습니다.")
    return out
  if method == "통분(together)":
    out = s.together(expr)
    proof.append("원래 분모 조건을 유지한 채 통분했습니다.")
    return out
  if method == "약분(cancel)":
    num, den = s.fraction(s.together(expr))
    out = s.cancel(expr)
    if den != 1 and den.free_symbols:
      proof.append(
        "분자 인수분해 "
        + inline(s.factor(num))
        + " · 원래 분모 "
        + inline(den)
        + " ≠ 0 조건을 유지한 채 약분했습니다."
      )
    else:
      proof.append("공통 인수를 약분했습니다.")
    return out
  if method == "부분분수(apart)":
    out = s.apart(expr, target) if target is not None else s.apart(expr)
    proof.append("원래 분모의 정의 조건을 유지한 채 부분분수로 분해했습니다.")
    return out
  if method == "분자(numer)":
    num, den = s.fraction(s.together(expr))
    if den != 1 and den.free_symbols:
      proof.append("원식 분모 " + inline(den) + " ≠ 0 조건을 함께 보존했습니다.")
    return num
  if method == "분모(denom)":
    _, den = s.fraction(s.together(expr))
    proof.append("통분한 식의 분모를 추출했습니다.")
    return den
  if method == "대수 전개(expand)":
    out = s.expand(expr)
    proof.append("대수적으로 전개했습니다.")
    return out
  if method == "인수분해(factor)":
    out = s.factor(expr)
    proof.append("유리수 범위에서 인수분해했습니다.")
    return out
  if method == "삼각 정리(trigsimp)":
    out = s.trigsimp(expr)
    proof.append("삼각 항등식으로 정리했습니다.")
    return out
  if method == "삼각 전개(expand_trig)":
    out = s.expand_trig(expr)
    proof.append("삼각함수를 전개했습니다.")
    return out
  if method == "로그 결합(logcombine)":
    # Never use force=True unless positivity is proven by guards.
    out = _with_positive_guards(
      s.refine(expr, asm) if asm is not s.S.true else expr,
      guards,
      lambda e: s.logcombine(e, force=False),
    )
    proof.append("실수 양수 조건이 확인된 항에 한해 로그를 결합했습니다.")
    return out
  if method == "로그 전개(expand_log)":
    out = _with_positive_guards(
      s.refine(expr, asm) if asm is not s.S.true else expr,
      guards,
      lambda e: s.expand_log(e, force=False),
    )
    proof.append("실수 양수 조건이 확인된 항에 한해 로그를 전개했습니다.")
    return out
  if method == "지수→삼각":
    out = expr.rewrite(s.cos)
    proof.append("지수 표현을 삼각·쌍곡선 함수로 변환했습니다.")
    return out
  if method == "삼각→지수":
    out = expr.rewrite(s.exp)
    proof.append("삼각·쌍곡선 함수를 지수 표현으로 변환했습니다.")
    return out
  if method == "가정 정리(refine)":
    out = s.refine(expr, asm) if asm is not s.S.true else expr
    proof.append("명시된 가정 아래 제곱근·절댓값 등을 정리했습니다.")
    return out
  if method == "부분식 치환(replace)":
    return expr
  raise Unsupported("지원하지 않는 변환 방식입니다.")


def _transform_at_path(node, path_parts, reader, transform_fn):
  """Apply transform_fn only to the AST node addressed by path_parts (0-based indices)."""
  if not path_parts:
    sub = reader.read(node)
    return transform_fn(sub), sub
  idx = path_parts[0]
  children = node.get("args", [])
  if idx < 0 or idx >= len(children):
    raise Unsupported("부분식 경로가 식의 범위를 벗어났습니다.")
  # Rebuild sympy expression bottom-up replacing only the targeted AST branch.
  replaced_child, old_sub = _transform_at_path(
    children[idx], path_parts[1:], reader, transform_fn
  )
  return _rebuild_with_child(node, idx, replaced_child, reader), old_sub


def _rebuild_with_child(node, target_idx, new_child, reader):
  op = node["op"]
  raw_args = node["args"]
  vals = [
    new_child if i == target_idx else reader.read(child) for i, child in enumerate(raw_args)
  ]
  if op == "neg":
    return -vals[0]
  if op == "hold":
    from .core import Held

    return Held(vals[0])
  if op == "+":
    return vals[0] + vals[1]
  if op == "-":
    return vals[0] - vals[1]
  if op == "*":
    return vals[0] * vals[1]
  if op == "/":
    reader.guard(s.Ne(vals[1], 0))
    return vals[0] / vals[1]
  if op == "^":
    return vals[0] ** vals[1]
  from .core import UNARY

  if op in UNARY:
    return UNARY[op](vals[0])
  if op == "invoke":
    fn = s.Function(node["value"], real=not reader.complex_mode)
    return fn(*vals)
  raise Unsupported("선택한 상위 노드 안의 부분식 재조립은 아직 지원하지 않습니다.")


def _parse_path(raw):
  text = (raw or "").strip()
  if not text or text == "root":
    return []
  parts = []
  for piece in text.split("."):
    if not piece.isdigit():
      raise Unsupported("부분식 경로는 '0.1' 같은 음이 아닌 정수 점 표기로 입력하세요.")
    parts.append(int(piece))
  return parts


def transform(node, reader, guards, opts, proof):
  method = opts.get("method", "정리(collect)")
  path_parts = _parse_path(opts.get("path", ""))
  target = None
  if opts.get("target"):
    t_reader = Reader(reader.table, reader.complex_mode)
    target = t_reader.read(opts["target"])
    guards = list(guards) + t_reader.guards
  power = None
  if opts.get("power"):
    p_reader = Reader(reader.table, reader.complex_mode)
    pval = p_reader.read(opts["power"])
    if not pval.is_Integer or pval < 0:
      raise Unsupported("차수는 0 이상의 정수로 입력하세요.")
    power = pval
  replacement = None
  if opts.get("replacement"):
    r_reader = Reader(reader.table, reader.complex_mode)
    replacement = r_reader.read(opts["replacement"])
    guards = list(guards) + r_reader.guards

  before = reader.read(node)
  if method == "부분식 치환(replace)":
    if replacement is None:
      raise Unsupported("치환할 새 식을 입력하세요.")
    if path_parts:
      after, old_sub = _transform_at_path(node, path_parts, reader, lambda _: replacement)
      proof.append(
        "경로 "
        + opts["path"]
        + "의 부분식 "
        + inline(old_sub)
        + "을(를) "
        + inline(replacement)
        + "(으)로 치환했습니다."
      )
    elif target is not None:
      after = before.subs(target, replacement)
      proof.append(inline(target) + "을(를) " + inline(replacement) + "(으)로 치환했습니다.")
    else:
      raise Unsupported("부분식 경로 또는 치환 대상 식을 지정하세요.")
  elif path_parts:
    after, old_sub = _transform_at_path(
      node,
      path_parts,
      reader,
      lambda sub: _apply_method(sub, method, target, power, guards, proof),
    )
    proof.append(
      "경로 " + opts["path"] + "의 부분식 " + inline(old_sub) + "에만 변환을 적용했습니다."
    )
  else:
    after = _apply_method(before, method, target, power, guards, proof)

  if invalid(after):
    proof.append("변환 결과가 실수 정의역을 벗어나 원식을 유지했습니다.")
    return result(
      "변환 실패 · 원식 유지",
      [row(latex(before), "원식 유지", guards, values(("", before)), status="unresolved")],
      proof,
    )
  details = values(("변환 전", before), ("변환 후", after))
  return result(
    method + " 결과",
    [row(latex(after), method, guards, values(("", after)), details=details)],
    proof,
  )


def _sample_points(free_vars):
  """Deterministic exact rational sample candidates for counterexample search only."""
  pool = [
    s.Rational(2),
    s.Rational(-2),
    s.Rational(3),
    s.Rational(-3),
    s.Rational(1, 2),
    s.Rational(-1, 2),
    s.Rational(1),
    s.Rational(-1),
    s.Rational(0),
    s.Rational(5, 2),
  ]
  if not free_vars:
    return [{}]
  if len(free_vars) == 1:
    return [{free_vars[0]: v} for v in pool]
  points = []
  for i in range(len(pool)):
    points.append({v: pool[(i + j * 2) % len(pool)] for j, v in enumerate(free_vars)})
  return points


def _guards_hold(guards, point):
  for _, test in guards:
    try:
      evaluated = s.simplify(test.subs(point))
    except (TypeError, ValueError):
      return False
    if evaluated is not s.true:
      return False
  return True


def verify_equivalence(lhs, rhs, guards, proof):
  """Prove equivalence under guards, find exact counterexample, or stay undecided."""
  diff = lhs - rhs
  asm = assumptions(guards) if guards else s.S.true
  if guards:
    proof.append(
      "가정·정의역 조건 " + ", ".join(inline(t) for _, t in guards) + " 아래에서 비교합니다."
    )

  # Symbolic equivalence proof attempts (never rely on numerics to claim equivalence).
  try:
    if not has_inert(diff):
      for candidate in (
        lambda e: s.refine(e, asm) if asm is not s.S.true else e,
        s.cancel,
        s.together,
        s.expand,
        s.trigsimp,
        lambda e: s.simplify(s.refine(e, asm) if asm is not s.S.true else e),
      ):
        reduced = candidate(diff)
        if reduced == 0 or reduced.is_zero is True:
          proof.append("기호 변형 결과 좌변 − 우변 = 0을 확인했습니다.")
          if any(o == "domain" for o, _ in guards):
            proof.append("원식과 변형식이 함께 정의되는 조건 아래에서만 동치입니다.")
          return result(
            "동치",
            [
              row(
                latex(lhs) + " = " + latex(rhs),
                "가정 아래 동치",
                guards,
                values(("좌변", lhs), ("우변", rhs)),
                status="complete",
              )
            ],
            proof,
            "solution",
          )
    elif s.simplify(diff) == 0:
      proof.append("미평가 구조를 포함한 기호 식의 차이가 0임을 확인했습니다.")
      return result(
        "동치",
        [
          row(
            latex(lhs) + " = " + latex(rhs),
            "가정 아래 동치",
            guards,
            values(("좌변", lhs), ("우변", rhs)),
            status="complete",
          )
        ],
        proof,
        "solution",
      )
  except (TypeError, ValueError, NotImplementedError):
    pass

  # Exact rational counterexample search (strictly for disproving equivalence).
  free_vars = sorted(lhs.free_symbols | rhs.free_symbols, key=str)
  if not has_inert(diff):
    for pt in _sample_points(free_vars):
      if not _guards_hold(guards, pt):
        continue
      try:
        lv = s.simplify(lhs.subs(pt))
        rv = s.simplify(rhs.subs(pt))
        dv = s.simplify(lv - rv)
      except (TypeError, ValueError):
        continue
      if invalid(lv) or invalid(rv):
        continue
      if dv != 0 and dv.is_zero is False:
        pt_text = ", ".join(inline(k) + "=" + inline(v) for k, v in pt.items())
        proof.append("반례 " + pt_text + "에서 좌변 " + inline(lv) + ", 우변 " + inline(rv))
        return result(
          "비동치",
          [
            row(
              latex(lhs) + r" \ne " + latex(rhs),
              "반례 확인",
              guards,
              details=values(("좌변", lv), ("우변", rv)),
              status="complete",
            )
          ],
          proof,
          "solution",
        )

  # Never classify failed proof as non-equivalent.
  proof.append("기호 동치 증명과 정확한 반례 탐색으로 판정하지 못했습니다.")
  return result(
    "판정 불가",
    [
      row(
        latex(lhs) + r" \stackrel{?}{=} " + latex(rhs),
        "동치 여부 판정 불가",
        guards,
        status="unresolved",
      )
    ],
    proof,
    "solution",
  )
