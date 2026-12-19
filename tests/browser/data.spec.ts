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
test("CSV 미리보기, 산점도와 선택한 열의 연결", async ({ page }) => {
  const cells = page.locator("article"),
    c = cells.first();
  await command(c, "data");
  await c.getByLabel("표 이름 (선택)").fill("거래량");
  const file = c.getByLabel("자료 파일");
  await file.setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("x,y\n1,2\n2,4\n3,6"),
  });
  await expect(c.locator(".dataset tbody tr")).toHaveCount(3);
  await expect(c.getByLabel("그래프 자료")).toHaveValue("1\t2\n2\t4\n3\t6");
  await run(c);
  await expect(c.locator(".plane circle")).toHaveCount(3);
  await expect(page.locator("aside nav")).toContainText("거래량");
  await expect(c.locator("h3")).toContainText("거래량");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const path = await (await download).path();
  await page.getByLabel("새 문서").click();
  await page.locator("header input[type=file]").setInputFiles(path);
  await expect(c.getByLabel("표 이름 (선택)")).toHaveValue("거래량");
  await expect(c.locator(".result")).toContainText("저장 당시");
  await page.getByRole("button", { name: "내보내기", exact: true }).click();
  await expect(page.getByRole("dialog").locator("textarea")).toHaveValue(
    /거래량/,
  );
  await page.keyboard.press("Escape");
  await c.getByRole("button", { name: "상수 행렬로 변환" }).last().click();
  const child = cells.nth(1);
  await expect(child.locator(".source")).toHaveValue("[2;4;6]");
  await run(child);
  await c.locator(".source").fill("x,y\n1,2\n2,3");
  await expect(child.locator(".result")).toContainText("재계산 필요");
  await file.setInputFiles({
    name: "big.csv",
    mimeType: "text/csv",
    buffer: Buffer.alloc(16385),
  });
  await expect(c.getByRole("alert")).toContainText("16 KiB");
});
test("정규·t 분위수와 이항 질량", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "distribution");
  await c.getByLabel("확률 계산").selectOption("분위수");
  await c.locator(".source").fill("0.975");
  await run(c);
  const first = c.locator(".conclusion .math").first();
  await expect(first).toHaveAttribute("data-tex", /^1.95996/);
  await c.locator(".source").fill("10^(-80)");
  await run(c);
  await expect(first).toHaveAttribute("data-tex", /^- *18[.]99163/);
  await c.locator(".source").fill("0.975");
  await c.getByLabel("확률분포", { exact: true }).selectOption("t");
  await run(c);
  await expect(first).toHaveAttribute("data-tex", /^2.22813/);
  await c.getByLabel("확률분포", { exact: true }).selectOption("이항");
  await c.getByLabel("확률 계산").selectOption("확률·밀도");
  await c.locator(".source").fill("2");
  await run(c);
  await expect(first).toHaveAttribute("data-tex", /frac.*3.*8/);
});
test("베르누이 확률의 조건과 밀도 모멘트", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "moments");
  await c.locator(".source").fill("x");
  await run(c);
  await expect(c.locator(".conditions").first().locator(".math")).toHaveCount(
    2,
  );
  await c.locator(".source").fill("1/x");
  await run(c);
  await expect(
    c.locator(".conditions").first().locator('.math[data-tex="p = 1"]'),
  ).toHaveCount(1);
  await c.locator(".source").fill("x");
  await c.getByLabel("확률 모형").selectOption("밀도");
  await run(c);
  await expect(c.locator(".conclusion .math").last()).toHaveAttribute(
    "data-tex",
    /frac.*1.*18/,
  );
});
test("결측 제외 뒤 표본분산과 열 간 상관계수", async ({ page }) => {
  const c = page.locator("article").first();
  await command(c, "data");
  await c.locator(".source").fill("x,y\n1,6\n9,\n2,4\n3,2");
  await run(c);
  await c
    .getByRole("button", { name: "기술통계", exact: true })
    .first()
    .click();
  const child = page.locator("article").nth(1);
  await run(child);
  await expect(child.locator(".result")).toContainText("결측 제외 행 · 2");
  await expect(
    child
      .locator(".answer")
      .filter({ hasText: "x 표본분산" })
      .locator(".conclusion .math"),
  ).toHaveAttribute("data-tex", "1");
  await expect(
    child
      .locator(".answer")
      .filter({ hasText: "상관계수" })
      .locator(".conclusion .math"),
  ).toHaveAttribute("data-tex", "-1");
});
test("한 표본 t와 좌측 정확 이항 검정", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "test");
  await c.locator(".source").fill("[1,2,3]");
  await c.getByLabel("귀무 평균").fill("2");
  await run(c);
  await expect(c.locator("h3")).toContainText("비기각");
  await expect(c.locator(".result")).toContainText("95% 신뢰구간");
  await c.getByLabel("유의수준").fill("0.999999999999");
  await run(c);
  await expect(c.locator(".result")).toContainText("1.0e-10% 신뢰구간");
  await c.getByLabel("유의수준").fill("0.05");
  await c.getByLabel("검정 방법").selectOption("정확 이항");
  await c.getByLabel("대립가설 방향").selectOption("좌측");
  await c.locator(".source").fill("0");
  await run(c);
  await expect(
    c
      .locator(".answer")
      .filter({ hasText: "p값" })
      .locator(".conclusion .math"),
  ).toHaveAttribute("data-tex", /frac.*1.*8/);
});
test("선형회귀에서 계수와 HC1 표준오차 비교", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "ols");
  await c.locator(".source").fill("[0,1;1,2;2,4]");
  await run(c);
  const row = c.locator(".report tbody tr").last().locator("td");
  await expect(row.nth(0)).toHaveText("1.5");
  await expect(row.nth(1)).toContainText("0.288675");
  await c.getByLabel("유의수준").fill("10^(-12)");
  await c.getByLabel("공분산 추정").selectOption("HC1");
  await run(c);
  await expect(row.nth(0)).toHaveText("1.5");
  await expect(c.locator(".report thead")).toContainText("99.9999999999% 상한");
  await expect(row.nth(1)).toContainText("0.204124");
});
test("점수벡터에 대입할 때 로그우도의 정의역과 모수 범위를 유지한다", async ({
  page,
}) => {
  const c = page.locator("article").first();
  await command(c, "mle");
  await c.locator(".source").fill("[1,1,1]");
  await c.getByLabel("모수 상한").fill("3/4");
  await run(c);
  await c
    .locator(".answer")
    .filter({ hasText: "점수벡터" })
    .getByText("대입", { exact: true })
    .click();
  const child = page.locator("article").last();
  await child.getByLabel("대입값").fill("p=1");
  await run(child);
  await expect(child.locator("h3")).toContainText("조건을 만족하지 않습니다");
  await child.getByLabel("대입값").fill("p=-1");
  await run(child);
  await expect(child.locator("h3")).toHaveText("정의되지 않음");
});
test("최대우도의 경계 포함과 열린 상한", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "mle");
  await c.locator(".source").fill("[1,0,1,1]");
  await run(c);
  await expect(
    c
      .locator(".answer")
      .filter({ hasText: "관측정보 역수" })
      .locator(".conclusion .math"),
  ).toHaveAttribute("data-tex", /frac.*3.*64/);
  await c.locator(".source").fill("[1,1,1]");
  await run(c);
  await expect(c.locator("h3")).toContainText("경계해");
  await c.getByLabel("모수 상한").fill("2");
  await run(c);
  await expect(
    c
      .locator(".answer")
      .filter({ hasText: "추정치 p" })
      .locator(".conclusion .math"),
  ).toHaveAttribute("data-tex", "1");
  await c.getByLabel("모수 상한").fill("1");
  await c.getByLabel("모수 경계").selectOption("제외");
  await run(c);
  await expect(c.locator("h3")).toContainText("미도달");
});
