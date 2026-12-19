"""Principal complex arithmetic, isolated from real ordering and optimization."""

import sympy as s

from .core import Reader, Unsupported, checked, inline, latex, result, row, values


def complex_calculation(data):
  reader = Reader(complex_mode=True)
  op = data["op"]
  if data.get("assume") or data.get("declarations"):
    raise Unsupported("복소수는 실수 가정과 기호표 지정값을 비우고 대입을 사용하세요.")
  proof = ["편각은 (−π, π]의 라디안입니다. 제곱근과 로그는 주가지를 사용합니다."]
  for guard in data["inherited"]:
    reader.guard(reader.read(guard["expr"]), guard["origin"])
  if op == "solve":
    if len(data["vars"]) != 1 or len(data["es"]) != 1:
      raise Unsupported("복소수 방정식은 미지수 한 개와 식 한 개를 선택하세요.")
    x = s.Symbol(data["vars"][0], complex=True)
    a, b = map(reader.read, data["es"][0]["args"])
    if (a - b).free_symbols - {x}:
      raise Unsupported("복소수 방정식에는 수치 계수를 사용하세요.")
    roots = s.solveset(a - b, x, domain=s.S.Complexes)
    if not isinstance(roots, s.FiniteSet) and roots is not s.EmptySet:
      return result(
        "복소수 해 미확인",
        [row(latex(roots), "유한 해집합 미확인", status="unresolved")],
        proof,
        "solution",
      )
    rows = []
    for root in roots:
      tests = checked(reader.guards, {x: root})
      if isinstance(tests, dict):
        continue
      if s.simplify((a - b).subs(x, root)) != 0:
        rows.append(row(latex(root), "검산 미확인", status="unresolved"))
        continue
      proof.append(inline(root) + " 대입 잔차 0")
      rows.append(
        row(
          latex(x) + "=" + latex(root),
          "복소수 해",
          tests[0],
          values((latex(x), root)),
          status="complete",
        )
      )
    return result(
      "복소수 방정식",
      rows or [row(r"\varnothing", "해 없음", status="complete")],
      proof,
      "solution",
    )
  f = reader.read(data["es"][0])
  right = Reader(complex_mode=True)
  mapping = {reader.read(eq["args"][0]): right.read(eq["args"][1]) for eq in data["bindings"]}
  tests = checked(reader.guards, mapping)
  extra = checked(right.guards, {})
  for check in [tests, extra]:
    if isinstance(check, dict):
      return check
  guards = tests[0] + extra[0]
  f = f.xreplace(mapping)
  if f.has(s.nan, s.zoo, s.oo):
    return result("정의되지 않음", [row("", "특이점", status="undefined")], proof)
  if op == "eigen":
    from .matrices import eigen_report

    return eigen_report(f, guards, True)
  if op != "complex":
    if op not in ("exact", "simplify", "factor", "expand", "substitute"):
      raise Unsupported("실수 전용 연산입니다.")
    if op in ("simplify", "expand", "factor"):
      f = {"simplify": s.simplify, "expand": s.expand, "factor": s.factor}[op](f)
    return result("복소수 값", [row(latex(f), "주가지", guards, values(("", f)))], proof)
  if f.free_symbols or f.is_Matrix:
    raise Unsupported("복소수 하나에 기호 값을 대입한 뒤 분석하세요.")
  r = s.simplify(s.Abs(f))
  theta = s.arg(f)
  polar = data["options"]["form"] == "극형식" and f != 0
  answer = (
    latex(r) + r"\exp\left(\mathrm{i}\cdot(" + latex(theta) + r")\right)"
    if polar
    else latex(s.expand_complex(f))
  )
  rows = [row(answer, "극형식" if polar else "직교형", guards, values(("", f)))]
  for label, v in [("켤레", s.conjugate(f)), ("크기", r), ("주편각", theta)]:
    if v is s.nan:
      rows.append(row("", "0의 편각은 정의되지 않음", status="undefined"))
    else:
      rows.append(row(latex(v), label, guards, values(("", v))))
  return result("복소수 분석", rows, proof)
