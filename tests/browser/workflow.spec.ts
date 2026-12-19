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
test("반복 표를 계산 도중 취소하면 완료 행과 미계산 행이 함께 저장된다", async ({
  page,
}) => {
  const c = page.locator("article");
  await command(c, "sweep");
  await c.locator(".source").fill("sin(x)+ln(1+x^2)");
  await c.getByLabel("반복 방식").selectOption("구간");
  await c.getByLabel("반복 끝").fill("199");
  await c.getByLabel("반복 간격").fill("1");
  // Cancel immediately after the first rendered checkpoint, independent of worker speed.
  await c.locator(".feedback").evaluate((feedback) => {
    const observer = new MutationObserver(() => {
      if (!/[1-9][0-9]*\/200행 완료/.test(feedback.textContent ?? "")) return;
      observer.disconnect();
      feedback.parentElement
        ?.querySelector<HTMLButtonElement>(".cancel")
        ?.click();
    });
    observer.observe(feedback, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  await c.locator(".execute .primary").click();
  await expect(c.locator(".feedback")).toContainText("중단됨");
  const rows = c.locator(".report tbody tr");
  await expect(rows).toHaveCount(200);
  await expect(rows.first()).toContainText("완료");
  await expect(rows.last()).toContainText("미계산");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const file = await (await saved).path();
  await page.getByLabel("새 문서").click();
  await page.locator("header input[type=file]").setInputFiles(file);
  await expect(c.locator(".stale")).toContainText("재계산 필요");
  await expect(rows.last()).toContainText("미계산");
});
test("매개변수 반복 표의 미정의 행과 정확한 끝점", async ({ page }) => {
  const cells = page.locator("article"),
    first = cells.first();
  await first.locator(".source").fill("1/x");
  await first.getByRole("button", { name: "반복 표 만들기" }).click();
  const c = cells.nth(1);
  await run(c);
  await expect(c.locator(".report tbody tr").nth(1)).toContainText(
    "정의되지 않음",
  );
  await expect(c.locator(".series polyline")).toHaveCount(2);
  await c.getByLabel("매개변수 목록").fill("[-1,1]");
  await run(c);
  await expect(c.locator(".series polyline")).toHaveCount(2);
  await c.locator(".source").fill("10^(400*x)");
  await run(c);
  await expect(c.locator(".report tbody tr").last()).toContainText(
    "완료 · 그래프 범위 밖",
  );
  await expect(c.locator(".report tbody tr").last()).toContainText(
    "1" + "0".repeat(400),
  );
  await c.locator(".source").fill("x^2");
  await c.getByLabel("반복 방식").selectOption("구간");
  await run(c);
  await expect(c.locator(".report tbody tr")).toHaveCount(4);
  await expect(c.locator(".report tbody tr").last()).toContainText("9/100");
  await expect(first.locator(".source")).toHaveValue("1/x");
});
