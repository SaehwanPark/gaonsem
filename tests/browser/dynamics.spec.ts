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
