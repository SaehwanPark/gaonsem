import { test, expect, type Locator } from "@playwright/test";
import type { Op } from "../../src/model";

async function command(c: Locator, op: Op) {
  await c.locator(".controls .command>button").click();
  await c.getByLabel("연산 검색").fill("/" + op);
  await c.getByLabel("연산 검색").press("Enter");
}
async function run(c: Locator) {
  await c.locator(".execute .primary").click();
  await expect(c.locator(".feedback")).toHaveText("계산 완료");
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
});
test("극한은 함수값과 좌우 방향을 구분한다", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("sin(x)/x");
  await command(c, "limit");
  await run(c);
  await expect(c.locator(".result")).toContainText("함수값 정의되지 않음");
  await c.locator(".source").fill("1/x");
  await run(c);
  await expect(c.locator("h3")).toHaveText("양쪽 극한 없음");
  await c.getByLabel("방향").selectOption("오른쪽");
  await run(c);
  await expect(c.locator("h3")).toHaveText("우극한");
});

test("실수 로그의 원시함수에서 한 구간을 선택해 대입한다", async ({ page }) => {
  const c = page.locator("article").first();
  await c.locator(".source").fill("1/x");
  await command(c, "integrate");
  await run(c);
  await expect(c.locator(".answer")).toHaveCount(2);
  await c.locator(".answer").first().getByText("대입", { exact: true }).click();
  const d = page.locator("article").last();
  await d.getByLabel("대입값").fill("x=-1");
  await run(d);
  await expect(d.locator(".conclusion .math")).toHaveAttribute("data-tex", "0");
});

test("일반 적분 발산과 별도 선택한 주값", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("1/x");
  await command(c, "definite");
  await c.getByLabel("하한").fill("-1");
  await run(c);
  await expect(c.locator("h3")).toHaveText("이상적분 발산");
  await c.getByLabel("적분 방법").selectOption("코시 주값");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute("data-tex", "0");
});

test("수치적분의 추정 오차와 예산 소진", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("exp(-x^2)");
  await command(c, "definite");
  await c.getByLabel("적분 방법").selectOption("수치");
  await run(c);
  await expect(c.locator(".decimal")).toContainText("0.7468241328124");
  await c.getByLabel("최대 평가 횟수").fill("1");
  await run(c);
  await expect(c.locator("h3")).toHaveText("수렴 미확인");
});

test("삼각형과 정육면체 반복 적분", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("1");
  await command(c, "multiple");
  await c.getByLabel("1차 상한").fill("1-x");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\frac{1}{2}",
  );
  await c.getByLabel("1차 상한").fill("1");
  await c.getByLabel("적분 순서").selectOption("삼중");
  await c.locator(".source").fill("x+y+z");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\frac{3}{2}",
  );
});

test("테일러 근사는 다항식만 근사로 이어 쓴다", async ({ page }) => {
  const c = page.locator("article").first();
  await c.locator(".source").fill("ln(1+x)");
  await command(c, "taylor");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /x\^\{4\}/,
  );
  await c.getByText("대입", { exact: true }).click();
  await expect(page.locator("article").last()).toContainText("근사 입력");
});

test("멱급수의 교대 끝점과 조화급수를 따로 확인한다", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("x^k/k");
  await command(c, "sum");
  await c.getByLabel("변수 k").click();
  await run(c);
  await expect(c.locator(".result")).toContainText("조건수렴");
  await expect(c.locator(".result")).toContainText("조화급수 발산");
});
