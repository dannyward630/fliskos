import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, test } from "node:test";
import { chromium } from "playwright";
import { startAppServer } from "../src/app.js";

let app, browser, page, projects;

const alpha = { id: "a", name: "Alpha & <Bravo>", path: "/fixtures/alpha", resources: [{ name: "api", type: "backend", status: "ready" }], stacks: [] };
const alphaTitle = "Alpha & <Bravo> · FliskOS";

function appUrl() {
  return app.url ?? `http://127.0.0.1:${app.server.address().port}`;
}

before(async () => {
  app = await startAppServer({ projects: [], probe: async () => ({ state: "supported", lifecycle: true }), dockerCheck: async () => true, claudeDesktopApp: () => null });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  if (app) await new Promise((resolve) => app.server.close(resolve));
});
beforeEach(async () => {
  projects = [alpha];
  page = await browser.newPage();
  await page.route("**/api/state", (route) => route.fulfill({ json: { collapsed: [] } }));
  await page.route("**/api/projects?*", (route) => route.fulfill({ json: { projects } }));
  await page.route("**/api/meta", (route) => route.fulfill({ json: { defaultParent: "/fixtures", templates: [], resourceTypes: ["backend", "frontend", "worker", "mcp", "bring-your-own", "sdk", "agent"] } }));
  await page.goto(appUrl());
  await page.locator("#overview-nav").waitFor();
});
afterEach(async () => page?.close());

async function selectAlpha(expected = alphaTitle) {
  await page.locator(".project-open:visible").first().click();
  await page.locator(".detail-title").waitFor();
  assert.equal(await page.title(), expected);
}

test("overview title is the default FliskOS branding", async () => {
  assert.equal(await page.title(), "FliskOS");
});

test("a visible selected project uses its literal name", async () => {
  await selectAlpha();
  assert.equal(await page.title(), alphaTitle);
});

test("New project dialog has its own title", async () => {
  await page.locator("#new-project-nav").click();
  await page.locator("#form-dialog[open]").waitFor();
  assert.equal(await page.locator("#form-title").textContent(), "New project");
  assert.equal(await page.title(), "New project · FliskOS");
});

test("Escape closes New project and restores the underlying title", async () => {
  await selectAlpha();
  await page.locator("#new-project-nav").click();
  const form = page.locator("#form-dialog[open]");
  await form.waitFor();
  assert.equal(await page.title(), "New project · FliskOS");
  await page.keyboard.press("Escape");
  await form.waitFor({ state: "detached" });
  await page.locator(".detail-title").waitFor();
  await page.waitForFunction((expected) => document.title === expected, alphaTitle, { timeout: 3500 });
  assert.equal(await page.title(), alphaTitle);
});

test("a successful project creation keeps the overlay until Done and then adopts the new title", async () => {
  const added = { id: "new", name: "new-shop", path: "/fixtures/new-shop", resources: [], stacks: [] };
  await page.route("**/api/projects/create", (route) => {
    projects = [alpha, added];
    return route.fulfill({ json: { ok: true, project: { id: added.id } } });
  });

  await selectAlpha();
  await page.locator("#new-project-nav").click();
  const form = page.locator("#form-dialog[open]");
  await form.waitFor();
  assert.equal(await page.title(), "New project · FliskOS");

  await form.locator("[name=name]").fill("new-shop");
  await form.locator("[name=parent]").fill("/fixtures");
  await form.getByRole("button", { name: "Create project" }).click();

  await form.getByRole("button", { name: "Done" }).waitFor();
  await page.locator(".detail-title").getByText("new-shop", { exact: true }).waitFor();
  assert.equal(await page.title(), "New project · FliskOS");

  await form.getByRole("button", { name: "Done" }).click();
  await form.waitFor({ state: "detached" });
  await page.waitForFunction((expected) => document.title === expected, "new-shop · FliskOS", { timeout: 3500 });
  assert.equal(await page.title(), "new-shop · FliskOS");
});
