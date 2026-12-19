import { useState, useRef } from "react";
import { readTable, chosen, fileLimit } from "./dataset";
import type { Cell } from "./model";

export function DataPreview({
  c,
  update,
  select,
}: {
  c: Cell;
  update: (value: string) => void;
  select: (indices: string) => void;
}) {
  const [message, warn] = useState("");
  const revision = useRef(c.rev);
  revision.current = c.rev;
  const loading = useRef(0);
  let table: ReturnType<typeof readTable> | undefined;
  try {
    table = readTable(c.source);
  } catch {
    /* Source diagnostics appear next to the run button. */
  }
  const selected = table
    ? chosen(table, c.settings.options.columns).filter(
        (i) => table?.types[i] === "수치",
      )
    : [];
  const pairs =
    table && selected.length === 2
      ? table.records
          .map((r) => selected.map((i) => r[i].trim()))
          .filter((r) => r.every(Boolean))
          .map((r) => r.join("\t"))
          .join("\n")
      : "";
  return (
    <section className="dataset">
      <div className="line">
        <input
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
          aria-label="자료 파일"
          disabled={!!c.ref}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const request = ++loading.current;
            if (file.size > fileLimit) {
              warn("16 KiB를 초과한 파일입니다.");
              return;
            }
            try {
              const raw = new TextDecoder("utf-8", { fatal: true }).decode(
                await file.arrayBuffer(),
              );
              if (request !== loading.current || revision.current !== c.rev)
                return;
              update(raw);
              warn("");
            } catch {
              warn("UTF-8 파일을 읽을 수 없습니다.");
            }
          }}
        />
        <small>머리글 포함 CSV 또는 탭 구분 · 16 KiB · 200행 × 20열</small>
      </div>
      {message && <span role="alert">{message}</span>}
      {table && (
        <>
          <small>
            처음 {Math.min(3, table.records.length)}행 미리보기 · 수치 열 두
            개를 고르면 선택 순서대로 산점도를 그립니다.
          </small>
          <div className="data-scroll">
            <table>
              <thead>
                <tr>
                  {table.headers.map((name, i) => (
                    <th key={name}>
                      <label>
                        <input
                          type="checkbox"
                          aria-label={name + " 열 선택"}
                          checked={selected.includes(i)}
                          disabled={table.types[i] !== "수치"}
                          onChange={(e) =>
                            select(
                              (e.target.checked
                                ? [...selected, i]
                                : selected.filter((j) => j !== i)
                              ).join(","),
                            )
                          }
                        />
                        {name}{" "}
                        {selected.includes(i)
                          ? "(" + (selected.indexOf(i) + 1) + ")"
                          : ""}
                      </label>
                      <small>{table.types[i]}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.records.slice(0, 3).map((r, i) => (
                  <tr key={i}>
                    {r.map((v, j) => (
                      <td key={table.headers[j]}>
                        {v.trim() ? v : <small>결측</small>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pairs && (
            <details>
              <summary>그래프 입력용 두 열 · 결측 제외</summary>
              <textarea
                aria-label="그래프 자료"
                readOnly
                value={pairs}
                onFocus={(e) => e.currentTarget.select()}
              />
            </details>
          )}
        </>
      )}
    </section>
  );
}
