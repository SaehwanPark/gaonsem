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
test("라플라스 역변환의 약분 전 제외점은 후속 대입에도 남는다", async ({
  page,
}) => {
  const c = page.locator("article").first();
  await command(c, "laplace");
  await c.getByLabel("라플라스 연산").selectOption("역변환");
  await c.locator(".source").fill("(s-1)/(s^2-1)");
  await run(c);
  await c.locator(".answer").first().getByText("대입", { exact: true }).click();
  const other = page.locator("article").last();
  await other.getByLabel("대입값").fill("s=1");
  await run(other);
  await expect(other.locator("h3")).toHaveText("정의되지 않음");
  await other.getByLabel("대입값").fill("s=2");
  await run(other);
  await expect(other.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /frac.*1.*3/,
  );
});

test("단측 라플라스 반평면과 초기값 검산", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "laplace");
  await c.locator(".source").fill("exp(-2t)");
  await run(c);
  await expect(c.locator(".conclusion .math").nth(1)).toHaveAttribute(
    "data-tex",
    /Re.*>-2/,
  );
  await c.getByLabel("라플라스 연산").selectOption("초기값 문제");
  await c.locator(".source").fill("y′+2y=0");
  await run(c);
  await expect(c.locator(".conclusion .math").last()).toHaveAttribute(
    "data-tex",
    /3 e.*- 2 t/,
  );
});
test("푸리에 부분합과 각주파수 변환", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "fourier");
  await c.locator(".source").fill("t");
  await run(c);
  await expect(c.locator(".series")).toContainText("부분합");
  await c.getByLabel("푸리에 연산").selectOption("각주파수 변환");
  await c.locator(".source").fill("exp(-abs(t))");
  await run(c);
  await expect(c.locator(".conclusion .math").first()).toHaveAttribute(
    "data-tex",
    /frac.*2.*w.*2/,
  );
  await expect(c.locator(".result")).toContainText("역변환 잔차 0");
  await c.locator(".source").fill("t*exp(-t^2)");
  await run(c);
  await expect(c.locator(".conclusion .math").first()).toHaveAttribute(
    "data-tex",
    /-.*mathrm.*i/,
  );
  await expect(c.locator(".result")).toContainText("역변환 잔차 0");
  await c.getByLabel("푸리에 연산").selectOption("각주파수 역변환");
  await c.locator(".source").fill("2/(1+w^2)");
  await run(c);
  await expect(c.locator("h3")).toHaveText("연속 푸리에 역변환");
  await expect(c.locator(".result")).toContainText("순변환 잔차 0");
});
test("표의 중간 결측을 시간 간격이 일정한 신호로 간주하지 않는다", async ({
  page,
}) => {
  const table = page.locator("article").first();
  await command(table, "data");
  await table.locator(".source").fill("signal\n1\n\n0\n-1");
  await run(table);
  await table.getByRole("button", { name: "스펙트럼" }).click();
  const spectrum = page.locator("article").last();
  await spectrum.locator(".execute .primary").click();
  await expect(spectrum).toContainText("시간 간격을 확인할 수 없습니다");
});

test("단측 스펙트럼과 미정의 위상", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "dft");
  await c
    .locator(".source")
    .fill("[1,sqrt(2)/2,0,-sqrt(2)/2,-1,-sqrt(2)/2,0,sqrt(2)/2]");
  await run(c);
  const rows = c.locator(".report tbody tr");
  await expect(rows.nth(1).locator("td").first()).toHaveText("1");
  await expect(rows.first().locator("td").last()).toHaveText("미정의");
  await expect(c.locator(".series")).toContainText("Hz");
});
test("입출력에서 가려진 불안정한 내부 모드를 제목에서도 구별한다", async ({
  page,
}) => {
  const c = page.locator("article");
  await command(c, "control");
  await c.getByLabel("선형계 표현").selectOption("상태행렬 A");
  await c.locator(".source").fill("[-1,0;0,1]");
  await c.getByLabel("입력 B").fill("[1;0]");
  await c.getByLabel("출력 C").fill("[1,0]");
  await run(c);
  await expect(c.locator("h3")).toContainText("입출력 안정 · 내부 불안정");
  await expect(c.locator(".result")).toContainText("가려진 내부 모드");
});
test("보드 선도와 공진점의 선 분리", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "control");
  await c.locator(".source").fill("1/(s+1)");
  await run(c);
  await expect(c.locator(".series")).toHaveCount(3);
  await expect(c.locator(".conclusion .math").last()).toHaveAttribute(
    "data-tex",
    /-45/,
  );
  await c.locator(".source").fill("(s^2+1)/(s^2+1)");
  await run(c);
  await expect(c.locator("h3")).toContainText(
    "입출력 안정 · 내부 안정성 별도 확인",
  );
  await expect(c.locator(".result")).toContainText("허수축 극점");
  await c.locator(".source").fill("1/(s^2+1)");
  await run(c);
  await expect(c.locator("h3")).toContainText("허수축");
  await expect(c.locator(".series").nth(1).locator("polyline")).toHaveCount(2);
});
test("열지도 시간과 안정성 한계", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "heat");
  await c.locator(".source").fill("sin(πx)");
  await c.locator(".execute .primary").click();
  await c.getByText("취소", { exact: true }).click();
  await expect(c.locator(".feedback")).toContainText("중단됨");
  await run(c);
  await expect(c.locator(".thermal canvas")).toBeVisible();
  await c.getByLabel("열지도 시간").press("Home");
  await expect(c.locator(".thermal label")).toContainText("시간 t = 0");
  await c.getByLabel("열지도 시간").fill("50");
  await expect(c.locator(".thermal label")).toContainText("시간 t = 0.05");
  await expect(c.locator(".stale")).toHaveCount(0);
  const save = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const path = await (await save).path();
  await page.getByLabel("새 문서").click();
  await page.locator("header input[type=file]").setInputFiles(path);
  await expect(c.getByLabel("열지도 시간")).toHaveValue("50");
  await page.getByRole("button", { name: "내보내기", exact: true }).click();
  await expect(page.getByRole("dialog").locator("textarea")).toHaveValue(
    /열지도 선택 시각 · t = 0[.]05/,
  );
  await page.keyboard.press("Escape");
  await c.getByLabel("시간 간격 Δt").fill("0.001");
  await c.locator(".execute .primary").click();
  await expect(c.locator(".feedback")).toContainText("불안정");
});
