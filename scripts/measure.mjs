import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
const browser = await chromium.launch();
let peakKiB = 0;
const cdp = await browser.newBrowserCDPSession();
const sampler = setInterval(async () => {
  try {
    const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
    const rss = execFileSync(
      "ps",
      ["-o", "rss=", "-p", processInfo.map((p) => p.id).join(",")],
      { encoding: "utf8" },
    );
    peakKiB = Math.max(
      peakKiB,
      rss
        .trim()
        .split(/\s+/)
        .reduce((sum, v) => sum + Number(v), 0),
    );
  } catch {
    /* A process may exit between enumeration and the sample. */
  }
}, 150);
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
    peakKiB = 0;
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
    console.log({ cache, bytes: size, first, repeat, recovery, peakKiB });
  }
} finally {
  clearInterval(sampler);
  await browser.close();
}
