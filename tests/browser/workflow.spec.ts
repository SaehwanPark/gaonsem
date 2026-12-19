import { readFile } from "node:fs/promises";
import { test, expect, type Locator } from "@playwright/test";
import { cell, documentFile, type Op } from "../../src/model";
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
test("200셀 문서에서 한도 안내 뒤에도 결과를 계산하고 저장한다", async ({
  page,
}) => {
  const doc = documentFile([
    cell("2+3"),
    ...Array.from({ length: 199 }, () => cell("설명", {}, "text")),
  ]);
  await page.locator("header input[type=file]").setInputFiles({
    name: "large.gaonsem.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect(page.locator("article")).toHaveCount(200);
  expect(page.workers()).toHaveLength(0);
  await page.locator(".add button").first().click();
  await expect(page.getByRole("alert")).toContainText("200개까지");
  await page.getByText("전체 재계산", { exact: true }).click();
  await expect(page.locator(".batch-status")).toHaveText("일괄 완료 1/1");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const path = await (await saved).path();
  await page.getByLabel("새 문서").click();
  await page.locator("header input[type=file]").setInputFiles(path);
  await expect(page.locator("article")).toHaveCount(200);
  await expect(page.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "5",
  );
});

test("함수와 후속 대입을 순서대로 한 번씩 일괄 재계산", async ({ page }) => {
  const cells = page.locator("article"),
    f = cells.first();
  const add = page.locator(".add button").first();
  await command(f, "define");
  await f.locator(".source").fill("f(x)=x^2+1");
  await add.click();
  const call = cells.nth(1);
  await call.locator(".source").fill("f(x)");
  const batch = page.locator(".batch-status");
  await page.getByText("전체 재계산", { exact: true }).click();
  await expect(batch).toContainText("일괄 완료 2/2");
  await call.locator(".next").getByText("대입", { exact: true }).click();
  const child = cells.nth(2);
  await child.getByLabel("대입값").fill("x=3");
  await run(child);
  await add.click();
  const other = cells.nth(3);
  await other.locator(".source").fill("7");
  await run(other);
  await f.locator(".source").fill("f(x)=x^2+2");
  await page.getByText("변경된 셀 재계산", { exact: true }).click();
  await expect(batch).toHaveText("일괄 완료 3/3");
  await expect(child.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "11",
  );
  await f.locator(".source").fill("f(x)=1+");
  await page.getByText("전체 재계산", { exact: true }).click();
  await expect(batch).toContainText("일괄 완료 4/4 · 실패 1 · 보류 2");
  await expect(other.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "7",
  );
});
test("단위원, 열린 경계, 최적점 등고선과 SVG 저장", async ({ page }) => {
  const c = page.locator("article");
  await command(c, "contour");
  await c.locator(".source").fill("x^2+y^2=1");
  await run(c);
  await expect(c.locator(".isoline.equation")).toHaveAttribute("d", /^M/);
  await c.getByLabel("가로 좌표 조회").press("End");
  await expect(c.locator(".contour output")).toContainText("(2, 0)");
  await c.getByText("좌표 중심 확대").click();
  await c.getByLabel("축별 구간 수").fill("80");
  await c.locator(".source").fill("x>=0,y>0,x+y<=1");
  await run(c);
  await expect(c.locator(".contour .region")).toHaveCount(1);
  await c.getByText("공통 영역", { exact: true }).click();
  await expect(c.locator(".contour .region")).toHaveCount(0);
  await expect(c.locator(".isoline.open")).toHaveAttribute(
    "stroke-dasharray",
    "5 5",
  );
  await expect(c.locator(".isoline.open")).toHaveAttribute("d", /^M[^M]+$/);
  await c.getByLabel("축별 구간 수").fill("48");
  await c.locator(".source").fill("x^2+y^2");
  await c.getByLabel("제약", { exact: true }).fill("x+y=1");
  await c.getByLabel("최적점 겹치기").selectOption("최소점");
  await run(c);
  await expect(c.locator(".contour")).toContainText("최소점 (0.5, 0.5)");
  await expect(c.locator(".isoline.level")).toHaveCount(2);
  const file = page.waitForEvent("download");
  await c.getByText("SVG 저장").click();
  expect((await file).suggestedFilename()).toContain(".svg");
});
test("곡면 회전과 단면을 저장하고 다시 열어 SVG와 좌표표 확인", async ({
  page,
}) => {
  const c = page.locator("article");
  await command(c, "surface");
  await c.locator(".source").fill("x^2+y^2");
  await run(c);
  await expect(c.locator(".mesh path")).toHaveCount(3200);
  await expect(c.locator(".contour")).toContainText("표본 최저점 (0, 0)");
  await c.getByLabel("곡면 회전").press("ArrowRight");
  await c.getByLabel("고정 좌표").fill("30");
  await expect(c.locator(".surface output")).toHaveText("x = 1");
  expect(
    (await c.locator(".surface .series svg").boundingBox())?.height,
  ).toBeGreaterThan(150);
  await c.locator(".surface summary").click();
  await expect(
    c.locator(".surface .dataset tbody tr").nth(20).locator("td").last(),
  ).toHaveText("1");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const path = await (await saved).path();
  await page.locator("header input[type=file]").setInputFiles(path);
  await expect(c.locator(".result")).toContainText("저장 당시");
  await expect(c.getByLabel("곡면 회전")).toHaveValue("39");
  await expect(c.getByLabel("고정 좌표")).toHaveValue("30");
  const drawing = page.waitForEvent("download");
  await c.getByText("곡면 SVG 저장").click();
  const savedDrawing = await drawing;
  expect(savedDrawing.suggestedFilename()).toContain(".svg");
  const xml = await readFile(await savedDrawing.path(), "utf8");
  expect(
    await page.evaluate((text) => {
      const doc = new DOMParser().parseFromString(text, "image/svg+xml");
      return [
        doc.querySelectorAll(".mesh path").length,
        doc.querySelectorAll("linearGradient stop").length,
        ...Array.from(doc.querySelectorAll("text"), (t) => t.textContent),
      ];
    }, xml),
  ).toEqual([3200, 5, "x", "y", "z", "높이 z", "0", "8"]);
  await c.getByText("시점 초기화").click();
  await expect(c.getByLabel("곡면 회전")).toHaveValue("38");
});

test("곡면과 단면은 극점을 가로지르지 않고 단위원 밖을 비운다", async ({
  page,
}) => {
  const c = page.locator("article");
  await command(c, "surface");
  await c.locator(".source").fill("1/(x-y)");
  await run(c);
  await expect(c.locator(".surface .series polyline")).toHaveCount(2);
  await c.getByLabel("고정 축").selectOption("y");
  await expect(c.locator(".surface output")).toHaveText("y = 0");
  await expect(c.locator(".surface .series polyline")).toHaveCount(2);
  expect(await c.locator(".mesh path").count()).toBeLessThan(3200);
  await c.locator(".source").fill("1/(x-y-1/40)^2");
  await run(c);
  await expect(c.locator(".surface .series polyline")).toHaveCount(2);
  expect(await c.locator(".mesh path").count()).toBeLessThan(3200);
  await c.locator(".source").fill("sqrt(1-x^2-y^2)");
  await run(c);
  await c.getByLabel("고정 좌표").press("End");
  await expect(c.locator(".surface")).toContainText("유효 표본이 없습니다");
  await c.locator(".surface summary").click();
  await expect(
    c
      .locator(".surface .dataset tbody td:last-child")
      .filter({ hasText: "미정의" }),
  ).toHaveCount(41);
});

test("높이 차이가 큰 곡면도 단면과 축을 유한한 좌표로 그린다", async ({
  page,
}) => {
  const c = page.locator("article");
  await command(c, "surface");
  await c.locator(".source").fill("10^308*y+x");
  await run(c);
  await c.getByLabel("고정 축").selectOption({ label: "x 고정" });
  await expect(c.locator(".surface .series svg")).toContainText(/e\+?308/);
  await expect(c.locator(".surface .series polyline").first()).toBeVisible();
  const svgs = c.locator(".surface svg");
  await expect(svgs).toHaveCount(2);
  expect(
    await svgs.evaluateAll((elements) =>
      elements.some((svg) => /NaN|Infinity/.test(svg.outerHTML)),
    ),
  ).toBe(false);
});
