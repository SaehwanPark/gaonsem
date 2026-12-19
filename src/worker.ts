import type { Job } from "./queue";
const files = import.meta.glob("../engine/*.py", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;
async function start(root: string) {
  const mod: typeof import("pyodide") = await import(
    /* @vite-ignore */ root + "pyodide.mjs"
  );
  const py = await mod.loadPyodide({ indexURL: root });
  await py.loadPackage(["mpmath", "sympy"]);
  py.FS.mkdir("engine");
  for (const [path, body] of Object.entries(files))
    py.FS.writeFile(path.slice(3), body);
  py.runPython("from engine.main import dispatch");
  return py;
}
let runtime: ReturnType<typeof start> | undefined;
self.onmessage = async ({ data }: { data: Job }) => {
  const { id, cell, rev } = data;
  try {
    if (data.input.tableResult) {
      self.postMessage({
        id,
        cell,
        rev,
        payload: { state: "done", result: data.input.tableResult },
      });
      return;
    }
    runtime ??= start(data.root);
    const py = await runtime;
    py.globals.set("request_json", JSON.stringify(data.input));
    const payload: unknown = JSON.parse(py.runPython("dispatch(request_json)"));
    self.postMessage({ id, cell, rev, payload });
  } catch (err) {
    console.error(err);
    self.postMessage({
      id,
      cell,
      rev,
      payload: {
        state: "error",
        message: "계산기 오류 · 실행을 누르면 워커를 다시 시작합니다.",
      },
    });
  }
};
