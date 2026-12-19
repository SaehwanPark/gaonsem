"""Keep rounded display and reusable input together, explicitly marked approximate."""

import mpmath as mp

from .core import row


def decimal(v, digits=15):
  if not mp.isfinite(v):
    raise ArithmeticError("유한한 근삿값이 아닙니다.")
  return mp.nstr(v, digits).replace("e+", "e").replace("e", "*10^(") + (
    ")" if "e" in mp.nstr(v, digits) else ""
  )


def approximate_row(label, v, guards=(), digits=15):
  if isinstance(v, mp.matrix):
    rows = [[decimal(v[i, j], digits) for j in range(v.cols)] for i in range(v.rows)]
    text = "[" + ";".join(",".join(r) for r in rows) + "]"
    formula = r"\begin{pmatrix}" + r"\\".join("&".join(r) for r in rows) + r"\end{pmatrix}"
  else:
    text = formula = decimal(v, digits)
  formula = formula.replace("*10^(", r"\cdot 10^{").replace(")", "}")
  choices = (
    [{"id": "v0", "label": "", "latex": formula, "source": text}] if len(text) <= 4096 else []
  )
  return row(formula, label + " · 근사", guards, choices, truncated=True)
