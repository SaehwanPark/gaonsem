import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const root = "node_modules/pyodide/";
const target = "public/runtime/";
await mkdir(target, { recursive: true });
await cp("node_modules/mathlive/fonts", "public/fonts", { recursive: true });
for (const name of [
  "pyodide.mjs",
  "pyodide.asm.js",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
]) {
  await cp(root + name, target + name);
}
const { version } = JSON.parse(await readFile(root + "package.json", "utf8"));
const { packages } = JSON.parse(
  await readFile(root + "pyodide-lock.json", "utf8"),
);
for (const key of ["mpmath", "sympy"]) {
  const { file_name, sha256 } = packages[key];
  const file = target + file_name;
  const matches = (data) =>
    createHash("sha256").update(data).digest("hex") === sha256;
  if (matches(await readFile(file).catch(() => ""))) continue;
  const url =
    "https://cdn.jsdelivr.net/pyodide/v" + version + "/full/" + file_name;
  const response = await fetch(url);
  const data = Buffer.from(await response.arrayBuffer());
  if (!response.ok || !matches(data))
    throw new Error("패키지 확인 실패 " + url);
  await writeFile(file, data);
}
