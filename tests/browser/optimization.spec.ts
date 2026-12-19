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
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
});
test("열린 경계의 하한, 포함된 경계와 실행 불가능", async ({ page }) => {
  const c = await example(page, "열린 경계의 최솟값");
  await run(c);
  await expect(c.locator("h3")).toContainText("미도달");
  await expect(c.locator(".next")).toHaveCount(0);
  await expect(c.locator("circle title")).toHaveCount(0);
  await c.getByLabel("제약", { exact: true }).fill("0<x<=1");
  await run(c);
  await expect(c.locator("h3")).toContainText("유일한 전역 최소점");
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /x=1.*=1/,
  );
  await expect(c.locator("circle title")).toHaveText("최적점 (1, 1)");
  await c.getByLabel("제약", { exact: true }).fill("x>1,x<=1");
  await run(c);
  await expect(c.locator("h3")).toHaveText("실행 가능 해 없음");
  await c.getByLabel("제약", { exact: true }).fill("");
  await c.locator(".source").fill("x^3");
  await run(c);
  await expect(c.locator("h3")).toHaveText("아래로 무한");
  await expect(c.locator(".result ul")).toContainText("국소 극값이 아님");
});
test("이차식의 유일한 해와 선형계획의 최적 선분", async ({ page }) => {
  const q = await example(page, "등식 제약 이차식");
  await run(q);
  await expect(q.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /frac\{1\}\{2\}.*frac\{1\}\{2\}.*frac\{1\}\{2\}/,
  );
  const lp = await example(page, "최댓값을 갖는 선분");
  await run(lp);
  await expect(lp.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /y=1 - x.*0, 1.*=1/,
  );
  await expect(lp.locator("h3")).toHaveText("여러 전역 최대점");
});
test("릿지의 순위 부족 분기와 계수 대입, 예측 및 잔차", async ({ page }) => {
  await example(page, "같은 열이 두 개인 릿지");
  const c = page.locator("article").first();
  await run(c);
  await expect(c.locator(".answer")).toHaveCount(2);
  await expect(c.locator(".conclusion .math").last()).toHaveAttribute(
    "data-tex",
    /2 - t.*t.*=0/,
  );
  await c.locator(".answer").first().getByText("대입", { exact: true }).click();
  const child = page.locator("article").last();
  await child.getByLabel("대입값").fill("λ=10");
  await run(child);
  await expect(child.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /frac\{1\}\{2\}.*frac\{1\}\{2\}/,
  );
  const details = child.locator(".metrics .math");
  await expect(details.nth(0)).toHaveAttribute("data-tex", /1.*2/);
  await expect(details.nth(1)).toHaveAttribute("data-tex", /-1.*-2/);
  expect(
    await details.evaluateAll((nodes) =>
      nodes.slice(2).map((el) => el.getAttribute("data-tex")),
    ),
  ).toEqual(["5", "5", "10"]);
  const identity = await example(page, "릿지 회귀 검산");
  await run(identity);
  await expect(identity.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /1.*2.*=10/,
  );
  await expect(identity.locator(".metrics .math").last()).toHaveAttribute(
    "data-tex",
    "10",
  );
});

async function consumer(c: Locator) {
  await c.locator(".source").fill("a ln(x)+(1-a)ln(y)");
  await c.locator(".controls .command>button").click();
  await c.getByLabel("연산 검색").fill("/maximize");
  await c.getByLabel("연산 검색").press("Enter");
  await c.getByLabel("제약", { exact: true }).fill("p x+q y<=m");
  await c.getByText("가정", { exact: true }).click();
  await c.locator('[data-field="assume"]').fill("p>0,q>0,m>0,0<a<1");
  for (const name of ["x", "y"]) await c.getByLabel("변수 " + name).click();
  await run(c);
}
test("양의 가격과 로그 효용의 수요 및 예산 승수", async ({ page }) => {
  const c = page.locator("article");
  await consumer(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /lambda=.*frac\{1\}\{m\}/,
  );
  await c.locator('[data-field="assume"]').fill("q>0,m>0,0<a<1");
  await run(c);
  await expect(c.locator("h3")).toContainText("미판정");
});

test("간접효용의 소득 미분과 승수의 차이", async ({ page }) => {
  const c = page.locator("article").first();
  await consumer(c);
  await c.getByText("비교정태", { exact: true }).nth(2).click();
  const d = page.locator("article").last();
  await d.getByLabel("변수 m").click();
  await run(d);
  await expect(d.locator(".result")).toContainText("예산 승수 · 일치");
  await c.locator('[data-field="assume"]').fill("p>0,q>0,m>0,a=0");
  await expect(d.locator(".result")).toContainText("재계산 필요");
});

test("수치 최적화는 시작점별 후보와 위반량을 보존한다", async ({ page }) => {
  const c = page.locator("article");
  await c.locator(".source").fill("(x-2)^2+(y-1)^2");
  await c.locator(".controls .command>button").click();
  await c.getByLabel("연산 검색").fill("/minimize");
  await c.getByLabel("연산 검색").press("Enter");
  await c.getByLabel("제약", { exact: true }).fill("x+y<=2,x>=0,y>=0");
  for (const name of ["x", "y"]) await c.getByLabel("변수 " + name).click();
  await c.getByLabel("최적화 방법").selectOption("수치");
  await run(c);
  await expect(c.locator(".result")).toContainText("제약 위반량");
  await expect(c.locator(".conclusion .math").last()).toHaveAttribute(
    "data-tex",
    "0.5",
  );
});
