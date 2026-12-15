import { chromium } from "playwright";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  let bytes = 0;
  const pending = [];
  page.on("requestfinished", (r) =>
    pending.push(
      r.sizes().then((s) => {
        bytes += s.responseBodySize;
      }),
    ),
  );
  const time = async (fn) => {
    const start = performance.now();
    await fn();
    return Math.round(performance.now() - start);
  };
  const compute = async () => {
    await page.locator(".source").fill("2^{100}+1");
    await page.locator(".execute .primary").click();
    await page.locator(".result:not(.stale) .conclusion").waitFor();
  };
  const url = process.argv[2] ?? "http://127.0.0.1:4173/";
  console.log("Chromium", browser.version());
  for (const cache of ["cold", "warm"]) {
    bytes = 0;
    await page.goto(url);
    await page.locator(".source").waitFor();
    const first = await time(compute);
    await Promise.all(pending);
    const size = bytes;
    const repeat = await time(compute);
    await page.locator(".source").fill("(x+1)^10000");
    await page.locator(".controls .command>button").click();
    await page.getByLabel("연산 검색").fill("/expand");
    await page.getByLabel("연산 검색").press("Enter");
    await page.locator(".execute .primary").click();
    await page.getByText("취소", { exact: true }).click();
    const recovery = await time(compute);
    console.log({ cache, bytes: size, first, repeat, recovery });
  }
} finally {
  await browser.close();
}
