import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { Doc, Result } from "../../src/model";

async function open(page: Page, title: string, count: number) {
  await page.goto("/");
  await page.getByRole("button", { name: "예제 모음" }).click();
  await page.getByRole("dialog").getByText(title, { exact: true }).click();
  await expect(
    page.locator(".result").filter({ hasText: "저장 당시" }),
  ).toHaveCount(count);
  expect(page.workers()).toHaveLength(0);
}

async function run(page: Page, count: number, all = false) {
  await page
    .getByRole("button", { name: all ? "전체 재계산" : "변경된 셀 재계산" })
    .click();
  await expect(page.locator(".batch-status")).toHaveText(
    "일괄 완료 " + count + "/" + count,
  );
  await expect(page.locator(".result.stale")).toHaveCount(0);
}

async function verify(page: Page, phrase: string) {
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const path = await (await saved).path();
  const doc: Doc = JSON.parse(await readFile(path, "utf8"));
  await page.getByLabel("새 문서").click();
  const requests: string[] = [];
  page.on("worker", (worker) => requests.push(worker.url()));
  await page.locator("header input[type=file]").setInputFiles(path);
  await expect(
    page.locator(".result").filter({ hasText: "저장 당시" }),
  ).toHaveCount(doc.cells.filter((c) => c.snapshot).length);
  expect(requests).toHaveLength(0);
  await page.getByRole("button", { name: "내보내기", exact: true }).click();
  const exported = page.waitForEvent("download");
  await page.getByRole("button", { name: "Markdown 다운로드" }).click();
  const md = await readFile(await (await exported).path(), "utf8");
  expect(md).toContain(doc.name);
  expect(md).toContain(phrase);
  expect(md).not.toContain("재계산 필요");
  return (id: string): Result => {
    const c = doc.cells.find((c) => c.id === id);
    if (!c?.snapshot || c.snapshot.stale) throw Error("결과 확인 필요 " + id);
    return c.snapshot.result;
  };
}

test("과목별 문서 · 예산과 가격으로 수요와 예산선을 다시 계산한다", async ({
  page,
}) => {
  await open(page, "경제학 · 예산과 수요", 7);
  const line = page.locator("#demand-10 .isoline.equation").first();
  await expect(page.locator("#demand-10 .contour")).toContainText(
    "지정점 (3, 6)",
  );
  const before = await line.getAttribute("d");
  await expect(page.locator("#demand-6 .conclusion .math")).toHaveAttribute(
    "data-tex",
    "3",
  );
  await page.locator("#demand-2 .source").fill("income(t)=16");
  await page.locator("#demand-3 .source").fill("price(t)=4");
  await expect(page.locator("#demand-10 .result")).toHaveClass(/stale/);
  await run(page, 7, true);
  await expect(line).not.toHaveAttribute("d", before ?? "");
  const get = await verify(page, "p 탄력성");
  expect(get("demand-6").rows[0].answer).toBe("2");
  expect(get("demand-7").rows[0].answer).toBe("8");
  expect(get("demand-8").rows[1].answer).toBe("-1");
  const graph = get("demand-10").field!;
  expect(graph.markers[0].at).toEqual([2, 8]);
  const [budget, utility] = graph.layers;
  expect(budget.segments.length).toBeGreaterThan(0);
  for (const [x, y] of budget.segments) expect(4 * x + y).toBeCloseTo(16, 10);
  expect(utility.segments.some(([x, y]) => x === 2 && y === 8)).toBe(true);
  await expect(page.locator("#demand-10 .contour")).toContainText(
    "지정점 (2, 8)",
  );
  await expect(page.locator("#demand-3 .source")).toHaveValue("price(t)=4");
});
test("과목별 문서 · 자료 수정이 산점도와 최소제곱 잔차에 반영된다", async ({
  page,
}) => {
  await open(page, "계량경제학 · 회귀 잔차", 2);
  await page.locator("#ols-2 .source").fill("x,y\n0,1\n1,2\n2,5");
  await run(page, 2);
  const get = await verify(page, "잔차 제곱합");
  expect(get("ols-2").plane?.points[2]).toEqual([2, 5]);
  const rows = get("ols-3").rows;
  expect(rows[1].answer).toBe("\\frac{2}{3}");
  expect(rows.find((r) => r.label === "잔차")?.answer).toContain(
    "- \\frac{2}{3}",
  );
  await expect(page.locator("#ols-2 .source")).toHaveValue(/2,5$/);
});
test("과목별 문서 · 전개 차수와 원함수의 정적분을 비교한다", async ({
  page,
}) => {
  await open(page, "수학 · 테일러 다항식", 2);
  await page.getByLabel("최고차수").fill("5");
  await run(page, 2, true);
  const get = await verify(page, "최고차수 5");
  const r = get("log-2");
  expect(r.rows[0].answer).toContain("x^{5}");
  const last = r.chart?.rows.at(-1);
  expect(last?.[1]).toBeCloseTo(Math.log(2), 12);
  expect(last?.[2]).toBeCloseTo(47 / 60, 12);
  expect(get("log-4").rows[0].answer).toMatch(/-1 .*ln.*4/);
  await expect(page.getByLabel("최고차수")).toHaveValue("5");
});
test("과목별 문서 · 초기 변위를 바꿔 감쇠진동의 기호해와 수치해를 비교한다", async ({
  page,
}) => {
  await open(page, "공학 · 감쇠진동", 3);
  await page.locator("#oscillator-2 .source").fill("initial(t)=2");
  await expect(page.locator(".result.stale")).toHaveCount(3);
  await run(page, 3);
  const get = await verify(page, "절대 차이 y");
  expect(get("oscillator-3").rows[0].answer).toContain("2 \\cos");
  const r = get("oscillator-5");
  expect(r.chart?.rows[0]).toEqual([0, 2, 0, 2, 0]);
  const errors = r.charts?.[0].rows ?? [];
  expect(errors).toHaveLength(101);
  expect(Math.max(...errors.flatMap((r) => r.slice(1)))).toBeLessThan(1e-7);
  await expect(page.locator("#oscillator-5 .series")).toHaveCount(2);
  await expect(page.locator("#oscillator-2 .source")).toHaveValue(
    "initial(t)=2",
  );
});
test("모바일에서 편집 중에는 교체를 취소할 수 있고 설명과 그래프는 화면에 맞는다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator(".source").fill("x+4");
  await page.getByLabel("문서 목차").click();
  await page.getByRole("button", { name: "예제 모음" }).click();
  const button = page
    .getByRole("dialog")
    .getByText("공학 · 감쇠진동", { exact: true });
  page.once("dialog", (d) => d.dismiss());
  await button.click();
  await expect(page.locator(".source")).toHaveValue("x+4");
  page.once("dialog", (d) => d.accept());
  await button.click();
  const text = page.getByLabel("설명", { exact: true }).first();
  await expect(text).toHaveValue(/초기 속도/);
  expect(await text.evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(
    true,
  );
  const plot = page.locator(".series svg").first();
  await expect(plot).toBeVisible();
  expect((await plot.boundingBox())?.height).toBeGreaterThan(100);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
  expect(page.workers()).toHaveLength(0);
});
