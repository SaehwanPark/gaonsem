// Regenerate with "UPDATE_LESSONS=1 npx vitest run scripts/lessons.test.ts" after uv sync.
// Use the same checked requests, snapshots and links as interactive work.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { format } from "prettier";
import { test, expect } from "vitest";
import {
  cell,
  completed,
  documentFile,
  follow,
  loadDocument,
  prepare,
  resultSchema,
  type Cell,
  type Op,
  type Settings,
} from "../src/model";

const regenerate = test.runIf(process.env.UPDATE_LESSONS === "1");

function lesson(key: string, title: string) {
  let doc = documentFile([], title);
  function add(item: Cell) {
    const id = key + "-" + (doc.cells.length + 1);
    item.id = id;
    doc.cells.push(item);
    if (item.kind === "text") return item;
    const input = prepare(item, doc);
    const response = input.localResult
      ? { state: "done", result: input.localResult }
      : JSON.parse(
          execFileSync(
            "uv",
            [
              "run",
              "python",
              "-c",
              "import sys; from engine.main import dispatch; print(dispatch(sys.stdin.read()))",
            ],
            { input: JSON.stringify(input), encoding: "utf8" },
          ),
        );
    expect(response.state, response.message).toBe("done");
    const result = resultSchema.parse(response.result);
    expect(result.rows.some((r) => r.status === "unresolved")).toBe(false);
    doc = completed(doc, id, result, "result-" + id);
    return doc.cells[doc.cells.length - 1];
  }
  return {
    text: (s: string) => add(cell(s, {}, "text")),
    math: (source: string, op: Op, settings: Partial<Settings> = {}) =>
      add(cell(source, { ...settings, op })),
    use: (c: Cell, index: number, op: Op, settings: Partial<Settings> = {}) => {
      const row = c.snapshot?.result.rows[0];
      if (!row) throw Error("선행 결과가 필요합니다.");
      const next = follow(c, row, row.values[index], op);
      Object.assign(next.settings, settings);
      return add(next);
    },
    save: async () => {
      const checked = loadDocument(JSON.stringify(doc));
      writeFileSync(
        "src/lessons/" + key + ".gaonsem.json",
        await format(JSON.stringify(checked), { parser: "json" }),
      );
    },
  };
}
regenerate(
  "예산과 수요",
  async () => {
    const l = lesson(
      "demand",
      "경제학 · 예산이 바뀌면 수요는 어떻게 달라질까?",
    );
    l.text(
      "두 재화 x, y에 소득을 절반씩 씁니다. y의 가격은 1입니다. 아래 income(0)은 소득, price(0)은 x의 가격입니다. 각각 16과 4로 바꾸고 전체 재계산을 눌러 보세요.",
    );
    l.math("income(t)=12", "define");
    l.math("price(t)=2", "define");
    l.text(
      "소득 m과 가격 p를 기호로 두고 로그효용을 최대화합니다. 최적점의 x와 y에 현재 값을 각각 대입한 뒤, x 수요를 p로 미분해 자기 가격탄력성을 구합니다.",
    );
    const demand = l.math("ln(x)+ln(y)", "maximize", {
      vars: ["x", "y"],
      constraints: "p*x+y<=m, x>0, y>0",
      assume: "p>0, m>0",
    });
    l.use(demand, 0, "substitute", { bindings: "m=income(0), p=price(0)" });
    l.use(demand, 1, "substitute", { bindings: "m=income(0), p=price(0)" });
    l.use(demand, 0, "statics", { vars: ["p"] });
    l.text(
      "자기 가격탄력성은 −1입니다. 소득과 가격이 모두 양수일 때 예산선의 기울기는 가격의 음수입니다. 같은 효용을 주는 조합에서는 x와 y의 곱이 일정합니다. 앞서 구한 수요식으로 표시한 점에서 무차별곡선과 예산선이 접하는지 확인하세요.",
    );
    l.math("price(0)*x+y=income(0)\nx*y=income(0)^2/(4*price(0))", "contour", {
      vars: ["x", "y"],
      options: {
        bounds: "[0,10;0,20]",
        resolution: "40",
        levels: "",
        marker: "[income(0)/(2*price(0));income(0)/2]",
      },
    });
    await l.save();
  },
  30000,
);
regenerate(
  "최소제곱",
  async () => {
    const l = lesson("ols", "계량경제학 · 관측값과 회귀 잔차");
    l.text(
      "x로 y를 설명하는 절편 포함 직선을 적합합니다. 아래 표의 마지막 행을 2,5로 바꾼 후 변경된 셀 재계산을 누르세요. 산점도, 기울기와 세 잔차를 비교하세요.",
    );
    const data = l.math("x,y\n0,1\n1,2\n2,4", "data");
    l.use(data, 0, "ols", {
      options: {
        response: "y",
        predictors: "x",
        intercept: "포함",
        covariance: "고전적",
      },
    });
    l.text(
      "잔차는 관측값에서 적합값을 뺀 값입니다. 절편이 있으므로 잔차 합이 0에 가까운지 확인하세요. 세 점만으로 인과관계를 판단할 수는 없습니다.",
    );
    await l.save();
  },
  30000,
);
regenerate(
  "테일러와 정적분",
  async () => {
    const l = lesson("log", "수학 · 로그함수와 테일러 다항식");
    l.text(
      "ln(1+x)를 0에서 전개합니다. 최고차수를 3에서 5로 바꾸고 전체 재계산을 누르세요. 그래프에서 x=1을 선택하면 두 값의 차이를 볼 수 있습니다.",
    );
    l.math("ln(1+x)", "taylor", {
      vars: ["x"],
      options: {
        center: "0",
        degree: "3",
        comparison: "구간 지정",
        left: "0",
        right: "1",
      },
    });
    l.text(
      "전개 차수에 따라 다항식은 바뀌지만 원함수의 정적분은 같습니다. 다음 셀의 정확한 값 2ln(2)−1과 비교하세요. 전개점 근처의 나머지 차수는 구간 전체의 오차 한계가 아닙니다.",
    );
    l.math("ln(1+x)", "definite", {
      vars: ["x"],
      options: { lower: "0", upper: "1" },
    });
    await l.save();
  },
  30000,
);
regenerate(
  "감쇠진동",
  async () => {
    const l = lesson("oscillator", "공학 · 감쇠진동의 기호해와 수치해");
    l.text(
      "초기 속도는 0입니다. 초기 변위 initial(t)=1을 initial(t)=2로 바꾸고 변경된 셀 재계산을 누르세요. 변위가 두 배가 되는지 확인하세요.",
    );
    l.math("initial(t)=1", "define");
    l.math("y″+2y′+5y=0", "ode", {
      options: { time: "t", states: "y", boundary: "y(0)=initial(0), y′(0)=0" },
    });
    l.text(
      "속도 v=y′를 도입한 같은 문제입니다. 첫 그래프에서 수치해와 선형 동차계의 기호해를, 아래 그래프에서 표본별 절대 차이를 읽으세요. 두 선이 겹쳐 보여도 오차는 남습니다.",
    );
    l.math("y′=v\nv′=-2v-5y", "ivp", {
      options: {
        time: "t",
        states: "y,v",
        boundary: "y(0)=initial(0), v(0)=0",
        end: "5",
        tol: "10^(-9)",
        samples: "100",
        reference: "선형 동차계",
      },
    });
    await l.save();
  },
  30000,
);
