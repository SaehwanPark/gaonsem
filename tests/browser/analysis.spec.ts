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
