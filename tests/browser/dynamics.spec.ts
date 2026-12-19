import { test, expect, type Locator } from "@playwright/test";
import type { Op } from "../../src/model";
async function command(c: Locator, op: Op) {
  await c.locator(".controls .command>button").click();
  await c.getByLabel("연산 검색").fill("/" + op);
  await c.getByLabel("연산 검색").press("Enter");
}
async function run(c: Locator) {
  await c.locator(".execute .primary").click();
  await expect(c.locator(".feedback")).toContainText(/계산 완료|오류|미지원/);
  await expect(c.locator(".feedback")).toHaveText("계산 완료");
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
});
test("도함수의 일반해와 초기·경계 조건", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "ode");
  const input = c.locator(".source");
  const boundary = c.getByLabel("초기·경계 조건");
  await input.fill("y′=2y");
  await run(c);
  await expect(c.locator("h3")).toHaveText("일반해");
  await boundary.fill("y(0)=3");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /3 e.*2 t/,
  );
  await input.fill("y″+2y′+5y=0");
  await boundary.fill("y(0)=1, y′(0)=-1");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /cos.*2 t/,
  );
  await input.fill("y''=0");
  await boundary.fill("y(0)=0,y(1)=1");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /=t$/,
  );
  await boundary.fill("y(0)=0,y(0)=1");
  await run(c);
  await expect(c.locator("h3")).toHaveText("조건 모순");
});

test("초기값 계산의 취소와 표본 상한, 저장한 경로 복원", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "ivp");
  await c.locator(".source").fill("y′=-y");
  const samples = c.getByLabel("출력 구간 수");
  await samples.fill("1000");
  await c.locator(".execute .primary").click();
  await c.getByText("취소", { exact: true }).click();
  await expect(c.locator(".feedback")).toContainText("중단됨");
  await samples.fill("1001");
  await c.locator(".execute .primary").click();
  await expect(c.locator(".feedback")).toContainText("1000");
  await samples.fill("20");
  await run(c);
  expect(
    (await c.locator(".series svg").boundingBox())?.height,
  ).toBeGreaterThan(150);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const path = await (await saved).path();
  await page.getByLabel("새 문서").click();
  const requests: string[] = [];
  page.on("worker", (w) => requests.push(w.url()));
  await page.locator("input[type=file]").setInputFiles(path);
  await expect(c.locator(".result")).toContainText("저장 당시");
  await expect(c.getByLabel("표본 선택")).toHaveAttribute("max", "20");
  await expect(c.locator(".series tbody")).toContainText("0.367879");
  expect(requests).toHaveLength(0);
  await page.getByRole("button", { name: "내보내기", exact: true }).click();
  await expect(page.getByRole("dialog").locator("textarea")).toHaveValue(
    /0\.367879/,
  );
});

test("시간 경로와 상태 표본을 함께 선택한다", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "ivp");
  await c.locator(".source").fill("y′=-y");
  await run(c);
  await expect(c.locator(".series tbody")).toContainText("0.367879");
  await c.getByLabel("표본 선택").press("Home");
  await expect(c.locator(".series tbody td").last()).toHaveText("1");
});

test("위상도의 닫힌 궤적과 잘못된 평형점", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "phase");
  await c.locator(".source").fill("x′=y\ny′=-x");
  await run(c);
  await expect(c.locator("h3")).toContainText("미확인");
  await expect(c.locator(".plane polyline")).toHaveCount(2);
  expect((await c.locator(".plane svg").boundingBox())?.height).toBeGreaterThan(
    200,
  );
  await c.getByLabel("축 범위", { exact: false }).fill("[-3,3;-2,2]");
  await c.getByLabel("평형점 (비우면 탐색)").fill("");
  await run(c);
  await expect(c.locator(".plane circle")).toHaveCount(3);
  await expect(c.locator(".plane [marker-end]").first()).toBeVisible();
  await page.getByRole("button", { name: "내보내기", exact: true }).click();
  await expect(page.getByRole("dialog").locator("textarea")).toHaveValue(
    /진행 순서별 좌표/,
  );
  await page.keyboard.press("Escape");
  await c.getByLabel("평형점 (비우면 탐색)").fill("[1;0]");
  await run(c);
  await expect(c.locator("h3")).toHaveText("평형점 아님");
});

test("차분방정식의 초기 상태 변경과 이산 경로", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "recurrence");
  await c.locator(".source").fill("x/2+1");
  await c.getByLabel("기간", { exact: true }).fill("2");
  await run(c);
  await expect(c.locator(".series tbody td").last()).toHaveText("1.5");
  await c.getByText("전체 표본 · 3개").click();
  const table = c.getByRole("table", { name: "전체 표본" });
  await expect(table.locator("td")).toHaveText(["0", "1", "1.5"]);
  await table.getByRole("button", { name: "1", exact: true }).click();
  await expect(c.getByLabel("표본 선택")).toHaveValue("1");
  await c.getByLabel("초기 상태").fill("2");
  await run(c);
  await expect(c.locator(".series tbody td").last()).toHaveText("2");
});

test("벨만 후진귀납과 할인 무한기간의 반복 한도", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "bellman");
  await c.locator(".source").fill("[2]");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /frac.*7.*2/,
  );
  await c.getByLabel("계획 기간").selectOption("할인 무한기간");
  await c.getByLabel("최대 반복").fill("1");
  await run(c);
  await expect(c.locator("h3")).toContainText("미수렴");
  await c.getByLabel("최대 반복").fill("100");
  await run(c);
  await expect(c.locator("h3")).toHaveText("할인 무한기간 · 수렴");
});
