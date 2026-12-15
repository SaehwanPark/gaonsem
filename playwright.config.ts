import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  timeout: 90000,
  expect: { timeout: 25000 },
  workers: 2,
  use: {
    actionTimeout: 15000,
    baseURL: "http://127.0.0.1:4182",
    screenshot: "only-on-failure",
    permissions: ["clipboard-read", "clipboard-write"],
  },
  webServer: {
    command:
      "npm run preview -- --host 127.0.0.1 --port 4182 --strictPort --bypass-lock",
    url: "http://127.0.0.1:4182",
    reuseExistingServer: false,
  },
});
