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
test("함수 정의와 호출·미분, 변경과 정의역", async ({ page }) => {
  const cells = page.locator("article"),
    f = cells.first();
  await command(f, "define");
  await f.locator(".source").fill("f(x)=x^2+1");
  await run(f);
  await page.locator(".add button").first().click();
  const c = cells.nth(1);
  await c.locator(".source").fill("f(3)");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "10",
  );
  await command(c, "diff");
  await c.locator(".source").fill("f(y)");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "2 y",
  );
  await f.locator(".source").fill("f(x)=1/x");
  await expect(c.locator(".result")).toContainText("재계산 필요");
  await run(f);
  await command(c, "exact");
  await c.locator(".source").fill("f(0)");
  await run(c);
  await expect(c.locator("h3")).toContainText("정의되지 않음");
});
