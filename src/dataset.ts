import { Diagnostic, parse, tex } from "./parser";
import type { Result, Row, Plane } from "./model";

export const fileLimit = 16384;
const numeric = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d{1,3}|\/\d+)?$/;
function numberValue(value: string) {
  if (!numeric.test(value)) return NaN;
  const [a, b = "1"] = value.split("/");
  const n = Number(a) / Number(b);
  return Number.isFinite(n) &&
    Number.isFinite(Number(b)) &&
    Math.abs(n) < 1e140 &&
    (n !== 0 || !/[1-9]/.test(a.split(/e/i)[0]))
    ? n
    : NaN;
}
// CSV quotes are syntax only. No field is interpreted as a spreadsheet formula.
export function readTable(raw: string) {
  if (new TextEncoder().encode(raw).length > fileLimit)
    throw new Diagnostic("표는 UTF-8 16 KiB 이내로 입력하세요.");
  const text = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n+$/, "");
  const sep = text.split("\n")[0].includes("\t") ? "\t" : ",";
  const records: string[][] = [];
  let record: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? "\n";
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === sep || ch === "\n") {
      record.push(field);
      field = "";
      closed = false;
      if (ch === "\n") {
        if (records.length && record.length !== records[0].length)
          throw new Diagnostic(
            records.length +
              1 +
              "행 " +
              (Math.min(record.length, records[0].length) + 1) +
              "열에서 열 수가 다릅니다.",
            i,
            i + 1,
          );
        records.push(record);
        record = [];
      }
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (closed || ch === '"')
      throw new Diagnostic("따옴표의 위치를 확인하세요.", i, i + 1);
    else field += ch;
  }
  if (quoted)
    throw new Diagnostic("따옴표를 닫으세요.", text.length, text.length);
  const headers = records.shift()?.map((v) => v.trim()) ?? [];
  headers.forEach((v, i) => {
    if (!v || v.length > 80)
      throw new Diagnostic(
        "1행 " + (i + 1) + "열에 1~80자의 머리글을 입력하세요.",
      );
    if (headers.indexOf(v) !== i)
      throw new Diagnostic("1행 " + (i + 1) + "열의 머리글이 중복됩니다.");
  });
  if (!records.length || records.length > 200 || headers.length > 20)
    throw new Diagnostic("머리글 아래에 1~200행, 최대 20열을 입력하세요.");
  const types = headers.map((_, i) => {
    const values = records.map((row) => row[i].trim()).filter(Boolean);
    return !values.length
      ? "빈 열"
      : values.every((v) => Number.isFinite(numberValue(v)))
        ? "수치"
        : "텍스트";
  });
  return { headers, records, types };
}
type Table = ReturnType<typeof readTable>;
export function chosen(t: Table, selected?: string) {
  if (selected === undefined)
    return t.types.flatMap((v, i) => (v === "수치" ? [i] : []));
  return selected ? selected.split(",").map(Number) : [];
}
function columnRow(t: Table, indices: number[], id: string): Row {
  const columns = indices.map((i) => t.headers[i]);
  const used: number[] = [],
    excluded: number[] = [],
    rows: string[] = [];
  t.records.forEach((r, i) => {
    const fields = indices.map((j) => r[j].trim());
    if (fields.includes("")) excluded.push(i + 1);
    else {
      used.push(i + 1);
      rows.push(
        fields
          .map((f) =>
            f.replace(/^\+/, "").replace(/[eE]\+?(-?\d+)/, "*10^($1)"),
          )
          .join(","),
      );
    }
  });
  const label =
    columns.join(" · ") +
    " · " +
    used.length +
    "행" +
    (excluded.length ? " · 결측 제외 " + excluded.join(", ") + "행" : "");
  const base = {
    id,
    label,
    conditions: [],
    sample: { columns, used, excluded },
  };
  if (!rows.length)
    return { ...base, status: "undefined", answer: "", values: [] };
  const source = "[" + rows.join(";") + "]";
  if (source.length > 4096)
    throw new Diagnostic(
      "선택한 열의 수식이 4,096자를 넘습니다. 열이나 행을 줄이세요.",
    );
  const latex = tex(parse(source));
  if (latex.length > 16384)
    throw new Diagnostic("수식 표시 한도를 초과했습니다. 행을 줄이세요.");
  return {
    ...base,
    status: "expression",
    answer: used.length > 10 ? "" : latex,
    values: [{ id: "v0", source, latex, label: "" }],
  };
}
function span(xs: number[]): [number, number] {
  const a = Math.min(...xs),
    b = Math.max(...xs),
    h = Math.max((b - a) * 0.1, Math.abs(a) * 1e-12, 1e-280);
  return a === b
    ? [a - (Math.abs(a) * 0.1 || 1), a + (Math.abs(a) * 0.1 || 1)]
    : [a - h, b + h];
}
export function dataResult(raw: string, selected?: string): Result {
  const t = readTable(raw);
  const indices = chosen(t, selected);
  if (
    !indices.length ||
    indices.some((i) => t.types[i] !== "수치") ||
    new Set(indices).size !== indices.length
  )
    throw new Diagnostic("연결할 수치 열을 선택하세요.");
  const rows = indices.map((i) => columnRow(t, [i], "c" + i));
  if (indices.length > 1) rows.unshift(columnRow(t, indices, "all"));
  let plane: Plane | undefined;
  if (indices.length === 2 && rows[0].sample?.used.length) {
    const [a, b] = indices;
    const points = rows[0].sample.used.map((i): [number, number] => [
      numberValue(t.records[i - 1][a].trim()),
      numberValue(t.records[i - 1][b].trim()),
    ]);
    plane = {
      axes: [t.headers[a], t.headers[b]],
      points,
      range: [
        ...span(points.map((p) => p[0])),
        ...span(points.map((p) => p[1])),
      ],
      arrows: [],
      curves: [],
    };
  }
  return {
    kind: "expression",
    title:
      "관측 자료 · " + t.records.length + "행" + (plane ? " · 산점도" : ""),
    rows,
    plane,
    proof: [
      "각 결과에서 선택한 열 중 빈칸이 있는 자료 행을 제외합니다. 행 번호는 머리글 다음부터 1로 셉니다. 원문을 유지하며 산점도 좌표는 근사입니다.",
    ],
  };
}
