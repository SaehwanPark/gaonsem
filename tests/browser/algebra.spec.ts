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
test("복소수 분석과 방정식 해의 수 체계 유지", async ({ page }) => {
  const c = page.locator("article").first();
  const input = c.locator(".source");
  await input.fill("3+4i");
  await command(c, "complex");
  await run(c);
  const answers = c.locator(".conclusion .math");
  await expect(answers.nth(1)).toHaveAttribute("data-tex", /3 - 4 .*i/);
  await expect(answers.nth(2)).toHaveAttribute("data-tex", "5");
  await input.fill("x^2+1=0");
  await command(c, "solve");
  await run(c);
  await expect(answers).toHaveCount(2);
  await c
    .locator(".next")
    .first()
    .getByText("복소수 분석", { exact: true })
    .click();
  const child = page.locator("article").last();
  await expect(child.getByLabel("수 체계")).toHaveValue("complex");
  await run(child);
  await expect(child.locator(".conclusion .math").nth(2)).toHaveAttribute(
    "data-tex",
    "1",
  );
});

test("기호 피벗의 두 분기와 역행렬", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("[a,0;0,1]");
  await command(c, "matrix");
  await run(c);
  await expect(c.locator(".answer").first()).toContainText("역행렬 없음");
  await expect(c.locator(".answer").last()).toContainText("랭크 2");
  await c.locator(".source").fill("[1,2;3,4]");
  await run(c);
  await expect(c.locator(".result")).toContainText("단위행렬");
});

test("열과 행 방향, 빈 영공간 기저", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("[1,2,3;2,4,6]");
  await command(c, "basis");
  await run(c);
  await expect(c.locator(".result")).toContainText("랭크 1 + 영공간 차원 2");
  await c.locator(".source").fill("[1,0;0,1]");
  await run(c);
  await expect(c.locator(".answer").first()).toContainText("빈 기저");
});

test("회전행렬의 실수와 복소수 대각화 판정", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("[0,-1;1,0]");
  await command(c, "eigen");
  await run(c);
  await expect(c.locator("h3")).toHaveText("실수 대각화 불가");
  await c.getByLabel("수 체계").selectOption("complex");
  await run(c);
  await expect(c.locator("h3")).toHaveText("복소수 대각화 가능");
});

test("축소 QR과 우변의 최소제곱 잔차", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("[1,0;1,1;1,2]");
  await command(c, "decompose");
  await c.getByLabel("분해", { exact: true }).selectOption("QR");
  await c.getByLabel("우변 b").fill("[1;2;3]");
  await run(c);
  await expect(c.locator(".result")).toContainText("잔차 노름");
  await expect(c.locator(".answer")).toHaveCount(4);
});

test("SVD 절단 기준과 최소노름해 근사 재사용", async ({ page }) => {
  const c = page.locator("article").first();
  await c.locator(".source").fill("[1,1;1,1]");
  await command(c, "svd");
  await c.getByLabel("우변 b").fill("[2;2]");
  await run(c);
  await expect(c.locator("h3")).toContainText("수치 랭크 1");
  await c
    .locator(".answer")
    .filter({ hasText: "최소노름해" })
    .getByText("근삿값 사용")
    .click();
  await expect(page.locator("article").last()).toContainText("근사 입력");
});

test("선형 영역의 투영을 반복 적분에 재사용한다", async ({ page }) => {
  const c = page.locator("article").first();
  await c.locator(".source").fill("x>=0,y>=0,x+y<=1");
  await command(c, "inequality");
  for (const v of ["x", "y"]) await c.getByLabel("변수 " + v).click();
  await run(c);
  await c.getByText("영역으로 반복 적분").click();
  const d = page.locator("article").last();
  await run(d);
  await expect(d.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\frac{1}{2}",
  );
  await c.locator(".source").fill("x+y<=2");
  await expect(d.locator(".result")).toContainText("재계산 필요");
});

test("원의 두 교점과 자유변수의 검산", async ({ page }) => {
  const c = page.locator("article");
  for (const input of ["x^2+y^2=1\nx=y", "xy=0\nx=0"]) {
    await c.locator(".source").fill(input);
    for (const v of ["x", "y"]) await c.getByLabel("변수 " + v).click();
    await run(c);
    if (input.startsWith("xy"))
      await expect(c.locator(".result")).toContainText("자유변수");
    else await expect(c.locator(".answer")).toHaveCount(2);
  }
});

test("이분법의 잔차와 특이점 진단", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("cos(x)=x");
  await command(c, "root");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /^0.73908513321/,
  );
  await c.locator(".source").fill("1/x=0");
  await c.getByLabel("왼쪽 끝").fill("-1");
  await run(c);
  await expect(c.locator(".result")).toContainText("특이점");
});
