import { expect, test, type Page } from "@playwright/test";

const SHOTS = "../docs/screenshots";
const REPLAY = "/replay/ucl-2025-26-md8";

/** Fail the test on any uncaught error or console error. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "page scrolls sideways").toBeLessThanOrEqual(1);
}

test("home table", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("table").first()).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-home.png` });
  expect(errors).toEqual([]);
});

test("replay plays, jumps between goals, and shows quakes", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/replay");
  await expect(page).toHaveURL(new RegExp(REPLAY));
  await expect(page.getByRole("heading", { name: /Matchday 8/ })).toBeVisible();
  await expect(page.getByText("not live")).toBeVisible();
  const next = page.getByRole("button", { name: "Next goal" }).filter({ visible: true }).first();
  for (let i = 0; i < 4; i++) await next.click();
  await page.waitForTimeout(1500);
  if (info.project.name === "phone") await page.getByRole("tab", { name: /Quakes/ }).click();
  await expect(page.getByRole("link", { name: /Sancet/ }).first()).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-replay.png` });
  // Late drama: just before Alisson's 90+4 winner.
  await page.goto(`${REPLAY}?t=96.2`);
  await next.click();
  await page.waitForTimeout(1800);
  if (info.project.name === "phone") await page.getByRole("tab", { name: /Table/ }).click();
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-replay-late.png` });
  expect(errors).toEqual([]);
});

test("replay scrubber works from the keyboard", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "keyboard path is a desktop concern");
  await page.goto(REPLAY);
  const slider = page.getByRole("slider").first();
  await slider.focus();
  await page.keyboard.press("End");
  await expect(page.getByText("61 of 61 goals")).toBeVisible();
  await page.keyboard.press("Home");
  await expect(page.getByText("0 of 61 goals")).toBeVisible();
});

test("matchday view", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/matchday");
  await expect(page.getByRole("heading", { level: 1, name: /Matchday/ })).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-matchday.png` });
  expect(errors).toEqual([]);
});

test("team page", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("link", { name: /ARS/ }).first().click();
  await expect(page).toHaveURL(/\/team\/ARS/);
  await expect(page.getByRole("heading", { name: "Where they finish" })).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-team.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("quake page and share card", async ({ page, request }, info) => {
  const errors = watchErrors(page);
  await page.goto("/quake/ucl-2025-26-md8-60");
  await expect(page.getByRole("heading", { name: /Alisson/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Copy link|Share/ }).first()).toBeVisible();
  const img = page.getByRole("img", { name: /Share card/ });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1200);
  for (const fmt of ["og", "square", "story"]) {
    const r = await request.get(`/api/cards/ucl-2025-26-md8-60.png?format=${fmt}`);
    expect(r.ok()).toBeTruthy();
    expect(r.headers()["content-type"]).toBe("image/png");
  }
  const share = await request.get("/q/ucl-2025-26-md8-60");
  expect(await share.text()).toContain('property="og:image"');
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-quake.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("how it works cites the regulations", async ({ page }, info) => {
  await page.goto("/how-it-works");
  await expect(page.getByRole("link", { name: /Article 18/ })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-method.png` });
});

test("unknown pages and teams recover", async ({ page }) => {
  await page.goto("/nowhere");
  await expect(page.getByRole("heading", { name: "Off the pitch" })).toBeVisible();
  await page.goto("/team/XXX");
  await expect(page.getByRole("heading", { name: "That did not load" })).toBeVisible();
  await expect(page.getByText(/no team/i)).toBeVisible();
});

test("premier league table and a club", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/premier-league");
  await expect(page.getByRole("heading", { level: 1, name: "Premier League" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /Down/ })).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-premier-league.png` });
  await page.getByRole("link", { name: /ARS/ }).first().click();
  await expect(page).toHaveURL(/\/premier-league\/team\/ARS/);
  await expect(page.getByRole("heading", { name: "Where they finish" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Show all 38 matches/ })).toBeVisible();
  expect(errors).toEqual([]);
});
