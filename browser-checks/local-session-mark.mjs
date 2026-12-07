import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startAppServer } from "../src/app.js";

test("local session mark is a named image", async () => {
  const app = await startAppServer({
    projects: [],
    probe: async () => ({ state: "supported", lifecycle: true, version: "1.3.145" }),
    dockerCheck: async () => true,
    claudeDesktopApp: () => null,
  });
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(app.url);
    const mark = page.locator(".brand").getByRole("img", { name: "Local session", exact: true });
    assert.equal(await mark.count(), 1);
    assert.equal(await mark.isVisible(), true);
    assert.equal(await mark.evaluate((element) => element.tabIndex), -1);
  } finally {
    try {
      await browser?.close();
    } finally {
      await new Promise(resolve => app.server.close(resolve));
    }
  }
});
