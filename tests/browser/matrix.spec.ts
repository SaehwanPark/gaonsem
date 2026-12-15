import { test, expect, type Page, type Locator } from "@playwright/test";
async function example(page: Page, title: string) {
  await page.getByRole("button", { name: "예제 모음" }).click();
  await page.getByRole("dialog").getByText(title, { exact: true }).click();
  return page.locator("article").last();
}
async function run(c: Locator) {
  await c.locator(".execute .primary").click();
  await expect(c.locator(".feedback")).toHaveText("계산 완료");
}
test("비대칭 이차형식의 기울기, 대칭 가정 위반, 차원 오류", async ({
  page,
}) => {
  await page.goto("/");
  const c = await example(page, "비대칭 이차형식");
  await run(c);
  const answers = c.locator(".conclusion .math");
  await expect(answers.first()).toHaveAttribute("data-tex", "A x + A^{T} x");
  await expect(answers.last()).toHaveAttribute("data-tex", /6.*14/);
  await c.getByLabel("대칭").check();
  await c.locator(".execute .primary").click();
  await expect(c.locator(".feedback")).toContainText("대칭 가정");
  await c.getByLabel("A 지정값").fill("[1,2;2,3]");
  await run(c);
  await expect(answers.first()).toHaveAttribute("data-tex", "2 A x");
  await c.getByLabel("대칭").uncheck();
  await c.getByLabel("A 지정값").fill("");
  await c.getByLabel("A 행", { exact: true }).fill("3");
  await expect(c.locator(".error")).toContainText("차원");
  await expect(c.locator(".execute .primary")).toBeDisabled();
});
test("야코비안의 방향과 프로베니우스 노름, 릿지 헤시안", async ({ page }) => {
  await page.goto("/");
  const j = await example(page, "선형 사상의 야코비안");
  await run(j);
  await expect(j.locator(".conclusion .math")).toHaveAttribute("data-tex", "A");
  await expect(j.locator(".conclusion small")).toContainText("m × n");
  const f = await example(page, "행렬의 제곱 노름");
  await run(f);
  await expect(f.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "2 X",
  );
  const r = await example(page, "릿지 목적식의 기울기");
  await run(r);
  await expect(r.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /lambda w.*X\^\{T\}.*X w.*y/,
  );
  await r.locator(".controls .command>button").click();
  await r.getByLabel("연산 검색").fill("/hessian");
  await r.getByLabel("연산 검색").press("Enter");
  await r.getByLabel("변수 w").click();
  await run(r);
  await expect(r.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /lambda.*I.*X\^\{T\} X/,
  );
});
