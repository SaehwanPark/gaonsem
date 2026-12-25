import { expressions, type Cell, type Doc } from "../src/model";
import { Diagnostic, tex } from "../src/parser";

export { Diagnostic };

export function expressionsToTex(c: Cell, doc?: Doc): string {
  if (c.settings.op === "data" || c.settings.op === "define") return "";
  return expressions(c, doc)
    .map((e) => tex(e))
    .join(",\\quad ");
}
