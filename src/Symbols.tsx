import { matrix, vector, scalar, type Table, type Declaration } from "./shapes";
import { display } from "./parser";
import { MathText } from "./shared";
export function Symbols({
  keys,
  table,
  change,
}: {
  keys: string[];
  table: Table;
  change: (next: Table) => void;
}) {
  return (
    <details className="symbols" open={keys.some((k) => !!table[k])}>
      <summary>기호와 차원</summary>
      <small>
        기호 차원은 같은 문자로 맞추세요. 값은 선택 사항입니다. 열벡터 [1;2] ·
        행렬 [1,2;0,3]
      </small>
      {keys.map((k) => {
        const d = table[k] ?? scalar;
        const update = (patch: Partial<Declaration>) =>
          change({ ...table, [k]: { ...d, ...patch } });
        return (
          <div key={k} className="line">
            <MathText text={display(k)} />
            <select
              aria-label={k + " 종류"}
              value={d.kind}
              onChange={(e) =>
                update(
                  e.target.value === "matrix"
                    ? matrix("m", "n")
                    : e.target.value === "vector"
                      ? vector("n")
                      : scalar,
                )
              }
            >
              <option value="scalar">스칼라</option>
              <option value="vector">열벡터</option>
              <option value="matrix">행렬</option>
            </select>
            {d.kind !== "scalar" && (
              <label>
                행
                <input
                  aria-label={k + " 행"}
                  value={d.rows}
                  onChange={(e) => update({ rows: e.target.value })}
                />
              </label>
            )}
            {d.kind === "matrix" && (
              <>
                <label>
                  열
                  <input
                    aria-label={k + " 열"}
                    value={d.cols}
                    onChange={(e) => update({ cols: e.target.value })}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={d.symmetric}
                    onChange={(e) => update({ symmetric: e.target.checked })}
                  />
                  대칭
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!d.invertible}
                    onChange={(e) => update({ invertible: e.target.checked })}
                  />
                  가역
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!d.pd}
                    onChange={(e) =>
                      update({
                        pd: e.target.checked,
                        ...(e.target.checked
                          ? { symmetric: true, invertible: true, psd: true }
                          : {}),
                      })
                    }
                  />
                  양의 정부호
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!d.psd}
                    onChange={(e) =>
                      update({
                        psd: e.target.checked,
                        ...(e.target.checked ? { symmetric: true } : {}),
                      })
                    }
                  />
                  양의 준정부호
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!d.fullColRank}
                    onChange={(e) => update({ fullColRank: e.target.checked })}
                  />
                  full rank
                </label>
              </>
            )}
            <input
              data-field="shape"
              aria-label={k + " 지정값"}
              value={d.value}
              placeholder="값 지정"
              onChange={(e) => update({ value: e.target.value })}
            />
          </div>
        );
      })}
    </details>
  );
}
