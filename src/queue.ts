import { z } from "zod";
import { resultSchema, type RequestData, type Result } from "./model";
const reply = z.discriminatedUnion("state", [
  z.object({ state: z.literal("progress"), result: resultSchema }),
  z.object({ state: z.literal("done"), result: resultSchema }),
  z.object({ state: z.enum(["unsupported", "error"]), message: z.string() }),
]);
export type Run =
  | z.infer<typeof reply>
  | { state: "queued" | "running" | "cancelled" | "timeout"; partial?: Result };
export type Job = {
  id: string;
  cell: string;
  rev: number;
  root: string;
  input: RequestData;
};
const envelope = z.object({
  id: z.string(),
  cell: z.string(),
  rev: z.number(),
  payload: z.unknown(),
});
export class Queue {
  private waiting: Job[] = [];
  private active?: Job;
  private partial?: Result;
  private worker?: Worker;
  private timer?: ReturnType<typeof setTimeout>;
  constructor(
    private notify: (job: Job, state: Run) => void,
    private create = () =>
      new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
    private timeout = 45000,
  ) {}
  get idle() {
    return !!this.worker && !this.active && !this.waiting.length;
  }
  push(job: Job) {
    this.cancel(job.cell);
    this.waiting.push(job);
    this.notify(job, { state: "queued" });
    this.next();
  }
  cancel(cell: string) {
    const pending = this.waiting.find((j) => j.cell === cell);
    this.waiting = this.waiting.filter((j) => j.cell !== cell);
    if (pending) this.notify(pending, { state: "cancelled" });
    if (this.active?.cell === cell) this.finish({ state: "cancelled" });
  }
  clear() {
    this.waiting = [];
    this.active = undefined;
    this.partial = undefined;
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = undefined;
  }
  private finish(state: Run) {
    const job = this.active;
    if (!job) return;
    if (
      (state.state === "cancelled" || state.state === "timeout") &&
      this.partial
    )
      state = { ...state, partial: this.partial };
    this.active = undefined;
    this.partial = undefined;
    clearTimeout(this.timer);
    if (["cancelled", "timeout", "error"].includes(state.state)) {
      this.worker?.terminate();
      this.worker = undefined;
    }
    this.notify(job, state);
    this.next();
  }
  private next() {
    if (this.active) return;
    const job = this.waiting.shift();
    if (!job) return;
    this.active = job;
    this.notify(job, { state: "running" });
    const fail = () => {
      if (this.active?.id === job.id)
        this.finish({
          state: "error",
          message: "계산기 오류 · 다시 실행하세요.",
        });
    };
    try {
      this.worker ??= this.create();
      const worker = this.worker;
      worker.onmessage = ({ data }: { data: unknown }) => {
        const parsed = envelope.safeParse(data);
        if (!parsed.success) {
          fail();
          return;
        }
        const { id, cell, rev, payload } = parsed.data;
        if (
          id !== this.active?.id ||
          cell !== this.active.cell ||
          rev !== this.active.rev
        )
          return;
        const r = reply.safeParse(payload);
        if (!r.success) {
          console.error(r.error);
          fail();
          return;
        }
        if (r.data.state === "progress") {
          this.partial = r.data.result;
          this.notify(job, r.data);
          return;
        }
        this.finish(r.data);
      };
      worker.onerror = fail;
      worker.onmessageerror = fail;
      this.timer = setTimeout(() => {
        if (this.active?.id === job.id) this.finish({ state: "timeout" });
      }, this.timeout);
      worker.postMessage(job);
    } catch {
      fail();
    }
  }
}
