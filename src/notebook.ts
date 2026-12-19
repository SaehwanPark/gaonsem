import { plan, parents, type Batch } from "./recalculation";
import {
  cell,
  cellLimit,
  changed,
  completed,
  documentFile,
  linked,
  prepare,
  type Cell,
  type Doc,
  type Graph,
} from "./model";
import { Queue, type Job, type Run } from "./queue";
export class Notebook {
  private previewJob?: { id: string; apply: (g: Graph) => void };
  private subscribers = new Set<() => void>();
  private queue = new Queue((job, status) => this.receive(job, status));
  private state = {
    doc: documentFile(),
    batch: undefined as Batch | undefined,
    runs: new Map<string, Run>(),
    saved: new Set<string>(),
    dirty: false,
  };
  subscribe = (f: () => void) => {
    this.subscribers.add(f);
    return () => {
      this.subscribers.delete(f);
    };
  };
  read = () => this.state;
  private emit(next: Partial<typeof this.state>) {
    this.state = { ...this.state, ...next };
    for (const notify of this.subscribers) notify();
  }
  private replace(doc: Doc) {
    const old = this.state.doc;
    const invalid = old.cells.filter(
      (c) => !doc.cells.some((n) => n.id === c.id && n.rev === c.rev),
    );
    for (const c of invalid) this.queue.cancel(c.id);
    const runs = new Map(this.state.runs);
    for (const c of invalid) runs.delete(c.id);
    this.emit({ doc, runs, dirty: true });
  }
  preview(c: Cell, apply: (g: Graph) => void) {
    if (
      !this.queue.idle ||
      !linked(this.state.doc, c) ||
      c.snapshot?.stale ||
      !c.snapshot?.result.graph
    )
      return;
    let input: Job["input"];
    try {
      input = prepare(c, this.state.doc);
    } catch {
      return;
    }
    const id = crypto.randomUUID();
    this.previewJob = { id, apply };
    this.queue.push({
      id,
      cell: "preview:" + c.id,
      rev: c.rev,
      root: new URL("./runtime/", document.baseURI).href,
      input,
    });
  }
  private receive(job: Job, status: Run) {
    if (this.previewJob?.id === job.id) {
      if (status.state === "queued" || status.state === "running") return;
      const { apply } = this.previewJob;
      this.previewJob = undefined;
      if (status.state === "done" && status.result.graph)
        apply(status.result.graph);
      return;
    }
    const { doc } = this.state;
    if (!doc.cells.some((c) => c.id === job.cell && c.rev === job.rev)) return;
    if (
      (status.state === "cancelled" || status.state === "timeout") &&
      status.partial
    ) {
      const partial = completed(doc, job.cell, status.partial, job.id);
      const saved = partial.cells.find((c) => c.id === job.cell)?.snapshot;
      if (saved) saved.stale = true;
      this.replace(partial);
    }
    if (status.state === "done") {
      this.replace(completed(doc, job.cell, status.result, job.id));
    } else if (
      ["error", "unsupported", "timeout"].includes(status.state) &&
      doc.cells.some(
        (c) => c.id === job.cell && c.snapshot && !c.snapshot.stale,
      )
    ) {
      this.replace(changed(doc, job.cell, {}));
    }
    this.emit({ runs: new Map(this.state.runs).set(job.cell, status) });
    const batch = this.state.batch;
    if (
      batch?.state === "running" &&
      batch.request === job.id &&
      !["running", "queued", "progress"].includes(status.state)
    ) {
      this.advance(batch, status.state === "done" ? "ok" : "failed");
    }
  }
  load(doc: Doc) {
    this.previewJob = undefined;
    this.queue.clear();
    this.emit({
      doc,
      dirty: false,
      batch: undefined,
      runs: new Map(),
      saved: new Set(
        doc.cells.flatMap((c) => (c.snapshot ? [c.snapshot.id] : [])),
      ),
    });
  }
  markSaved() {
    this.emit({ dirty: false });
  }
  rename(name: string) {
    this.replace({ ...this.state.doc, name });
  }
  edit(c: Cell, patch: Partial<Cell>, run = false) {
    if (
      Object.keys(patch).every(
        (k) => k === "visual" || k === "heatFrame" || k === "camera",
      )
    ) {
      const { doc } = this.state;
      this.replace({
        ...doc,
        cells: doc.cells.map((x) => (x.id === c.id ? { ...x, ...patch } : x)),
      });
      return;
    }
    if (c.kind === "math") this.stopBatch();
    this.replace(changed(this.state.doc, c.id, patch));
    if (run) this.run(c.id);
  }
  add(c: Cell, after?: string) {
    if (this.state.doc.cells.length >= cellLimit) return false;
    this.stopBatch();
    const { doc } = this.state;
    const list = [...doc.cells];
    if (
      !after &&
      list.length === 1 &&
      !list[0].source &&
      !list[0].snapshot &&
      c.source
    )
      list.splice(0, 1, c);
    else
      list.splice(
        after ? list.findIndex((n) => n.id === after) + 1 : list.length,
        0,
        c,
      );
    this.replace({ ...doc, cells: list });
    requestAnimationFrame(() => {
      const el = document.getElementById(c.id);
      el?.scrollIntoView({ block: "nearest" });
      el?.querySelector<HTMLElement>(
        c.settings.op === "substitute"
          ? '[data-field="bindings"]'
          : "textarea,math-field",
      )?.focus({ preventScroll: true });
    });
    return true;
  }
  remove(c: Cell) {
    this.stopBatch();
    const next = changed(this.state.doc, c.id, {});
    next.cells = next.cells
      .filter((n) => n.id !== c.id)
      .map((n) =>
        n.ref?.cell === c.id ? { ...n, ref: undefined, missing: true } : n,
      );
    if (!next.cells.length) next.cells.push(cell());
    this.replace(next);
  }
  recalculate(changedOnly: boolean) {
    if (
      this.state.batch?.state === "running" ||
      [...this.state.runs.values()].some((r) =>
        ["queued", "running", "progress"].includes(r.state),
      )
    )
      return;
    const order = plan(this.state.doc, changedOnly);
    const batch: Batch = {
      state: "running",
      order,
      count: 0,
      failed: [],
      blocked: [],
    };
    this.emit({ batch });
    this.next(batch);
  }
  private next(batch: Batch) {
    if (this.state.batch !== batch || batch.state !== "running") return;
    const id = batch.order[batch.count];
    if (!id) {
      this.emit({ batch: { ...batch, state: "done" } });
      return;
    }
    const doc = this.state.doc;
    const c = doc.cells.find((v) => v.id === id);
    if (
      !c ||
      !linked(doc, c) ||
      parents(c, doc).some(
        (p) => batch.failed.includes(p) || batch.blocked.includes(p),
      )
    ) {
      this.emit({
        runs: new Map(this.state.runs).set(id, {
          state: "error",
          message: "선행 셀 실패 또는 출처 재선택 필요",
        }),
      });
      this.advance(batch, "blocked");
      return;
    }
    const request = crypto.randomUUID();
    try {
      const input = prepare(c, doc);
      this.emit({ batch: { ...batch, request } });
      this.queue.push({
        cell: id,
        rev: c.rev,
        id: request,
        input,
        root: new URL("./runtime/", document.baseURI).href,
      });
    } catch (e) {
      if (c.snapshot && !c.snapshot.stale) this.replace(changed(doc, id, {}));
      this.emit({
        runs: new Map(this.state.runs).set(id, {
          state: "error",
          message: e instanceof Error ? e.message : "입력을 확인하세요.",
        }),
      });
      this.advance(batch, "failed");
    }
  }
  private advance(batch: Batch, outcome: "ok" | "failed" | "blocked") {
    const id = batch.order[batch.count];
    const updated = { ...batch, count: batch.count + 1, request: undefined };
    if (outcome !== "ok") updated[outcome] = [...batch[outcome], id];
    this.emit({ batch: updated });
    queueMicrotask(() => this.next(updated));
  }
  stopBatch() {
    const batch = this.state.batch;
    if (batch?.state !== "running") {
      if (batch) this.emit({ batch: undefined });
      return;
    }
    this.emit({ batch: { ...batch, state: "cancelled" } });
    if (batch.request) this.queue.cancel(batch.order[batch.count]);
  }
  run(id: string) {
    this.stopBatch();
    const { doc } = this.state;
    const c = doc.cells.find((x) => x.id === id);
    if (!c || !linked(doc, c)) return;
    let input: Job["input"];
    try {
      input = prepare(c, this.state.doc);
    } catch {
      return;
    }
    this.queue.push({
      cell: id,
      rev: c.rev,
      id: crypto.randomUUID(),
      input,
      root: new URL("./runtime/", document.baseURI).href,
    });
  }
  cancel(id: string) {
    if (this.state.batch?.state === "running") this.stopBatch();
    else this.queue.cancel(id);
  }
}
