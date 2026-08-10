import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:3000",
    locale: "ru-RU",
    timezoneId: "Europe/Moscow",
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  projects: [
    { name: "iphone-375", use: { ...devices["iPhone SE"], browserName:"chromium", viewport: { width: 375, height: 667 } } },
    { name: "iphone-390", use: { ...devices["iPhone 13"], browserName:"chromium", viewport: { width: 390, height: 844 } } },
    { name: "iphone-393", use: { ...devices["iPhone 13"], browserName:"chromium", viewport: { width: 393, height: 852 } } },
    { name: "iphone-landscape", use: { ...devices["iPhone 13"], browserName:"chromium", viewport: { width: 844, height: 390 } } },
    { name: "iphone-430", use: { ...devices["iPhone 14 Pro Max"], browserName:"chromium", viewport: { width: 430, height: 932 } } },
    { name: "desktop-1280", use: { viewport: { width: 1280, height: 900 } } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 1000 } } }
  ],
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: true,
    timeout: 120_000
  }
});
