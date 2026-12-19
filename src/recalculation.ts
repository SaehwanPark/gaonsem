import { dependencies } from "./functions";
import type { Doc, Cell } from "./model";
export function parents(c: Cell, doc: Doc) {
  return [
    ...new Set([
      ...(c.ref ? [c.ref.cell] : []),
      ...dependencies(c, doc).map((u) => u.cell),
    ]),
  ];
}
export function plan(doc: Doc, changedOnly: boolean) {
  const byId = new Map(doc.cells.map((c) => [c.id, c]));
  const visited = new Set<string>(),
    visiting = new Set<string>(),
    order: string[] = [];
  const selected = new Set<string>();
  function visit(c: Cell) {
    if (visiting.has(c.id)) throw Error("셀 연결에 순환이 있습니다.");
    if (visited.has(c.id) || c.kind !== "math") return;
    visiting.add(c.id);
    const sources = parents(c, doc);
    for (const id of sources) {
      const source = byId.get(id);
      if (source) visit(source);
    }
    visiting.delete(c.id);
    visited.add(c.id);
    if (
      !changedOnly ||
      !c.snapshot ||
      c.snapshot.stale ||
      c.missing ||
      sources.some((id) => selected.has(id))
    ) {
      order.push(c.id);
      selected.add(c.id);
    }
  }
  for (const c of doc.cells) visit(c);
  return order;
}
export type Batch = {
  state: "running" | "done" | "cancelled";
  order: string[];
  count: number;
  failed: string[];
  blocked: string[];
  request?: string;
};
