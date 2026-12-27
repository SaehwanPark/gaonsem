import { test, expect, type Locator } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { type Op } from "../../src/model";
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
});
async function command(c: Locator, op: Op) {
  await c.locator(".controls .command>button").click();
  await c.getByLabel("연산 검색").fill("/" + op);
  await c.getByLabel("연산 검색").press("Enter");
}
async function run(c: Locator) {
  await c.locator(".execute .primary").click();
  await expect(c.locator(".feedback")).toContainText(
    /계산 완료|오류|미지원|시간 초과/,
  );
  await expect(c.locator(".feedback")).toHaveText("계산 완료");
}
test("오류에서 실행을 차단하고 취소 후 같은 리비전의 정수를 복사한다", async ({
  page,
}) => {
  const c = page.locator("article");
  const input = c.locator(".source");
  await input.fill("\\frac{1}{");
  await expect(c.locator(".error")).toContainText("분모");
  await expect(c.locator(".primary")).toBeDisabled();
  await input.fill("1/2x");
  await expect(c.locator(".error")).toContainText("어디까지");
  await input.fill("2^{100}+1");
  await input.press("Shift+Enter");
  await c.getByText("취소", { exact: true }).click();
  await expect(c.locator(".feedback")).toContainText("중단됨");
  await run(c);
  await c.getByText("복사", { exact: true }).click();
  await page.getByRole("dialog").getByText("LaTeX", { exact: true }).click();
  await page.getByText("복사하기").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "1267650600228229401496703205377",
  );
  await page.keyboard.press("Escape");
  await input.fill("1/3+1/6");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\frac{1}{2}",
  );
  await input.fill("\\sqrt{2}");
  await command(c, "numeric");
  await c.getByLabel("유효 자릿수").fill("50");
  await run(c);
  await expect(c.locator(".decimal")).toHaveText(
    "≈ 1.4142135623730950488016887242096980785696718753769",
  );
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\sqrt{2}",
  );
});
test("시각 편집과 LaTeX, 전개·인수분해·미분", async ({ page }) => {
  const c = page.locator("article");
  const input = c.locator(".source");
  await input.fill("(x-1)^2");
  await c.getByText("수식", { exact: true }).click();
  await expect(c.locator("math-field")).toBeVisible();
  await c.getByText("LaTeX", { exact: true }).click();
  await expect(input).toHaveValue("(x-1)^2");
  await command(c, "expand");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "x^{2} - 2 x + 1",
  );
  await input.fill("x^2-2x+1");
  await command(c, "factor");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /x - 1.*\^\{2\}/,
  );
  await input.fill("\\sin(x^2)");
  await command(c, "diff");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /2 x.*cos.*x\^\{2\}/,
  );
});
test("약분 조건과 복사, 대입, 확대와 후속 셀 무효화", async ({ page }) => {
  await page.getByText("약분과 제외점").click();
  const c = page.locator("article").first();
  await run(c);
  await c.getByText("복사", { exact: true }).click();
  await expect(page.getByLabel("복사 미리보기")).toHaveValue(
    /\$\$[\s\S]*x \+ 2.*x \\neq 2[\s\S]*\$\$/,
  );
  await page.keyboard.press("Escape");
  await c.getByText("대입", { exact: true }).click();
  const child = page.locator("article").last();
  await child.getByLabel("대입값").fill("x=2");
  await run(child);
  await expect(child.locator("h3")).toHaveText("정의되지 않음");
  await child.getByLabel("대입값").fill("x=3");
  await run(child);
  await expect(child.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "5",
  );
  await c.locator(".actions").getByText("그래프", { exact: true }).click();
  const plot = page.locator("article").nth(1);
  await run(plot);
  await expect(plot.locator(".chart circle")).toHaveCount(1);
  await expect(plot.locator(".chart")).toContainText("제외점 (2, 4)");
  await plot.getByLabel("확대").click();
  await expect(plot.locator(".result:not(.stale) .chart circle")).toHaveCount(
    1,
  );
  await c.locator(".source").fill("x+2");
  await expect(page.locator(".stale")).toHaveCount(3);
  await expect(child.locator(".primary")).toBeDisabled();
});
test("조건별 선형·이차·연립과 가짜 해·부분해", async ({ page }) => {
  const c = page.locator("article").first();
  const input = c.locator(".source");
  await input.fill("ax=b");
  await expect(c.locator(".error")).toContainText("풀 변수");
  await c.getByLabel("변수 x").click();
  await run(c);
  await expect(c.locator(".answer")).toHaveCount(3);
  await c.getByText("대입", { exact: true }).click();
  const child = page.locator("article").nth(1);
  await child.getByLabel("대입값").fill("a=3,b=1");
  await run(child);
  await expect(child.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\frac{1}{3}",
  );
  await child.getByLabel("대입값").fill("a=0,b=0");
  await run(child);
  await expect(child.locator("h3")).toContainText("선택한 답");
  for (const [s, count] of [
    ["a x^2=b", 5],
    ["x+y=2\nx+a y=b", 3],
    ["x+y=3\nx-y=1", 1],
    ["x^2+1=0", 1],
    ["(x^2-1)/(x-1)=2", 1],
    ["\\sin(x)=x/2", 1],
  ] as const) {
    await input.fill(s);
    if (s.startsWith("a")) await c.getByLabel("변수 x").click();
    if (s.includes("\n"))
      for (const v of ["x", "y"]) await c.getByLabel("변수 " + v).click();
    await run(c);
    await expect(c.locator(".answer")).toHaveCount(count);
    if (s.includes("x-y"))
      await expect(c.locator(".conclusion .math")).toHaveAttribute(
        "data-tex",
        /2.*1/,
      );
    if (s.includes("=0") || s.includes(")/(x"))
      await expect(c.locator(".conclusion")).toContainText("해 없음");
    if (s.includes("sin"))
      await expect(c.locator("h3")).toHaveText("완전성 미확인");
  }
});
test("자료와 슬라이더 선택값, 정적 미리보기, 손상된 파일 복구", async ({
  page,
}) => {
  await page.getByText("관측점과 기울기").click();
  const c = page.locator("article");
  await run(c);
  const slider = c.getByLabel("a 슬라이더");
  await slider.focus();
  await page.keyboard.down("ArrowRight");
  await expect(c.getByText(/슬라이더 미리보기/)).toBeVisible();
  await expect(c.getByLabel("a current")).toHaveValue("1");
  await page.keyboard.up("ArrowRight");
  await expect(c.getByLabel("a current")).toHaveValue("1.5");
  await slider.press("ArrowRight");
  await expect(c.getByLabel("a current")).toHaveValue("2");
  await expect(
    c.locator(".result:not(.stale) tbody tr:last-child td:last-child"),
  ).toHaveText("7");
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const raw = await readFile(await (await downloaded).path());
  await page.getByLabel("새 문서").click();
  const workers = page.workers().length;
  const file = page.locator("input[type=file]");
  await file.setInputFiles({
    name: "test.json",
    mimeType: "application/json",
    buffer: raw,
  });
  await expect(c.locator(".result")).toContainText("저장 당시");
  await expect(slider).toHaveValue("2");
  expect(page.workers().length).toBe(workers);
  await file.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert")).toContainText("열기 실패");
  await expect(c.locator("tbody tr")).toHaveCount(4);
  await page.getByRole("button", { name: "내보내기", exact: true }).click();
  const report = page.getByRole("dialog").locator("textarea");
  await expect(report).toHaveValue(/매개변수 \$a=2\$/);
  await expect(report).toHaveValue(/\| 3 \| 7 \| 7 \|/);
});
test("분수 좌표가 제외점과 같으면 관측값을 유지하고 예측은 비운다", async ({
  page,
}) => {
  const c = page.locator("article");
  await c.locator(".source").fill("(3t-1)/(3t-1)");
  await command(c, "plot");
  await c.locator(".plot-controls summary").click();
  await c.getByLabel("관측 자료").fill("1/3, 2.00\n1/2, 1.00");
  await run(c);
  await expect(c.locator(".chart circle")).toHaveCount(1);
  await expect(c.locator("tbody tr").first().locator("td")).toHaveText([
    "1/3",
    "2.00",
    "정의되지 않음",
  ]);
  await expect(c.locator("tbody tr td:last-child")).toHaveText([
    "정의되지 않음",
    "1",
  ]);
  await page.getByRole("button", { name: "내보내기", exact: true }).click();
  const report = page.getByRole("dialog").locator("textarea");
  await expect(report).toHaveValue(/가로축 \$t\\in/);
  await expect(report).toHaveValue(/\| 1\/3 \| 2\.00 \| 정의되지 않음 \|/);
});
test("좁은 화면의 1/x 그래프는 0에서 끊어진다", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  const c = page.locator("article");
  await c.locator(".source").fill("1/x");
  await command(c, "plot");
  await c.getByLabel("가로 최소").fill("-2");
  await c.getByLabel("가로 최대").fill("2");
  await c.locator(".plot-controls summary").click();
  await c.getByLabel("관측 자료").fill("1 1");
  await run(c);
  await expect(c.locator("path.curve")).toHaveCount(2);
  await expect(c.locator("tbody tr td:last-child")).toHaveText("1");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});

test("근호에서 미분으로 이어 가고 바뀐 가정을 다시 선택한다", async ({
  page,
}) => {
  const c = page.locator("article").first();
  await c.locator(".source").fill("\\sqrt{x^2}");
  await command(c, "simplify");
  await run(c);
  await c.locator(".actions").getByText("미분", { exact: true }).click();
  const child = page.locator("article").last();
  await run(child);
  await expect(child.locator(".answer")).toHaveCount(3);
  await expect(child.locator(".answer").last()).toContainText("미분 불가능");
  await c.getByText("가정", { exact: true }).click();
  await c.locator("[data-field=assume]").fill("x>0");
  await expect(page.locator(".stale")).toHaveCount(2);
  await run(c);
  await child
    .getByText("연결할 답 선택")
    .locator("..")
    .getByRole("button")
    .click();
  await run(child);
  await expect(child.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "1",
  );
  await expect(child.locator(".conditions .math")).toHaveAttribute(
    "data-tex",
    "x > 0",
  );
});
test("이차식의 양의 근과 매개변수 조건을 같이 전달한다", async ({ page }) => {
  const c = page.locator("article").first();
  await c.locator(".source").fill("a x^2=b");
  await c.getByLabel("변수 x").click();
  await run(c);
  await c
    .locator(".answer")
    .first()
    .getByText("대입", { exact: true })
    .last()
    .click();
  const child = page.locator("article").last();
  await child.getByLabel("대입값").fill("a=-2,b=-8");
  await run(child);
  await expect(child.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "2",
  );
  await child.getByLabel("대입값").fill("a=0,b=0");
  await run(child);
  await expect(child.locator("h3")).toContainText("선택한 답");
});
test("시각 모드에서 분수를 직접 입력해 실행한다", async ({ page }) => {
  await page.getByRole("button", { name: "수식", exact: true }).click();
  const editor = page.locator("math-field");
  await editor.click();
  await expect(editor).toBeFocused();
  await page.keyboard.type("1");
  await expect(page.locator(".interpret .math").first()).toHaveAttribute(
    "data-tex",
    "1",
  );
  await page.keyboard.press("Slash");
  await page.keyboard.type("3");
  await expect(page.locator(".interpret .math").first()).toHaveAttribute(
    "data-tex",
    "\\frac{1}{3}",
  );
  await run(page.locator("article"));
  await expect(page.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\frac{1}{3}",
  );
  await page.getByRole("button", { name: "LaTeX", exact: true }).click();
  await expect(page.locator(".source")).toHaveValue(/frac/);
});
test("미해결 범위에서 잔차 그래프로 이동하고 원문과 연결을 유지한다", async ({
  page,
}) => {
  const root = page.locator("article").first();
  await root.locator(".source").fill("\\sin(x)=x/2");
  await run(root);
  await root.getByRole("button", { name: "좌변 − 우변 그래프" }).click();
  const graph = page.locator("article").last();
  await run(graph);
  await expect(graph.locator(".curve")).toHaveCount(1);
  await expect(graph.locator(".actions .next")).toHaveCount(0);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  const path = await (await saved).path();
  await page.locator("input[type=file]").setInputFiles(path);
  await expect(graph.locator(".result")).toContainText("저장 당시");
  await root.locator(".source").fill("x=0");
  await expect(graph.locator(".result")).toContainText("재계산 필요");
});

test("미지원 함수와 인수 오류는 워커 생성 전에 위치를 표시한다", async ({
  page,
}) => {
  const c = page.locator("article");
  const input = c.locator(".source");
  for (const source of ["2+sec(x)", "2+csc(x)", "2+cot(A)", "sin(x,y)"]) {
    await input.fill(source);
    await expect(c.locator(".primary")).toBeDisabled();
    await expect(c.locator(".error")).toContainText(
      source.startsWith("2") ? "위치 3" : "인수",
    );
  }
  await input.press("Shift+Enter");
  await expect
    .poll(() => input.evaluate((e: HTMLTextAreaElement) => e.selectionStart))
    .toBe(5);
  await input.fill("");
  await c.getByText("수식", { exact: true }).click();
  const editor = c.locator("math-field");
  await editor.click();
  await expect(editor).toBeFocused();
  await editor.pressSequentially("cot(A)");
  await expect(c.locator(".error")).toContainText("곱셈");
  await c.locator(".error").click();
  await expect(input).toBeFocused();
  expect(page.workers()).toHaveLength(0);
});

test("상수 팔레트에서 정확식과 근삿값을 분리하고 이윤 변수에 대입한다", async ({
  page,
}) => {
  const c = page.locator("article");
  const input = c.locator(".source");
  await c.getByTitle("원주율").click();
  await command(c, "numeric");
  await c.getByLabel("유효 자릿수").fill("30");
  await run(c);
  await expect(c.locator(".decimal")).toHaveText(
    "≈ 3.14159265358979323846264338328",
  );
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\pi",
  );
  await command(c, "exact");
  await input.fill("sin(π)+ln(ℯ)");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute("data-tex", "1");
  await input.fill("\\varpi+e");
  await command(c, "substitute");
  await c.getByLabel("대입값").fill("\\varpi=2,e=3");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute("data-tex", "5");
});

test("시각 편집에서 자연상수와 변수 e를 구별한다", async ({ page }) => {
  const c = page.locator("article");
  await c.getByText("수식", { exact: true }).click();
  await c.locator("math-field").click();
  await c.getByTitle("자연상수").click();
  await c.getByText("LaTeX", { exact: true }).click();
  await expect(c.locator(".source")).toHaveValue(
    /\\mathrm\{e\}|\\exponentialE|ℯ/,
    { timeout: 3000 },
  );
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "\\mathrm{e}",
  );
});

test("실수 거듭제곱과 기호 지수 미분의 조건을 이어 쓴다", async ({ page }) => {
  const c = page.locator("article").first();
  const input = c.locator(".source");
  await input.fill("(-8)^(1/3)");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "-2",
  );
  await input.fill("x^α");
  await command(c, "diff");
  await c.getByLabel("변수 alpha").click();
  await run(c);
  await expect(c.locator(".conditions .math").first()).toHaveAttribute(
    "data-tex",
    "x > 0",
  );
  await expect(c.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    /ln/,
  );
  await c.getByText("대입", { exact: true }).click();
  const child = page.locator("article").last();
  await child.getByLabel("대입값").fill("x=1,α=2");
  await run(child);
  await expect(child.locator(".conclusion .math")).toHaveAttribute(
    "data-tex",
    "0",
  );
});

test("라디안과 역함수의 주값, 끝점 미분 범위를 확인한다", async ({ page }) => {
  const c = page.locator("article");
  const input = c.locator(".source");
  await c.getByLabel("함수 삽입").selectOption("tan");
  await expect(input).toHaveValue("tan(x)");
  await input.fill("tan(π/4)");
  await run(c);
  await expect(c.locator(".conclusion .math")).toHaveAttribute("data-tex", "1");
  await input.fill("asin(x)");
  await c.getByText("수식", { exact: true }).click();
  await expect(c.locator("math-field")).toBeVisible();
  await command(c, "diff");
  await run(c);
  await expect(c.locator(".conditions [data-tex='x < 1']")).toHaveCount(1);
  await expect(c.locator(".result")).toContainText("주값");
});
