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

/** Start as a visitor who follows Arsenal (or no club, with "none"). */
async function follow(page: Page, code: string | null) {
  await page.addInitScript((c) => {
    if (c === null) localStorage.removeItem("pq.team.ucl");
    else localStorage.setItem("pq.team.ucl", c);
  }, code);
}

test("first visit asks for a club, then leads with it", async ({ page }, info) => {
  const errors = watchErrors(page);
  await follow(page, null);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Which club do you follow?" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-pick.png` });
  await page.getByRole("button", { name: "Arsenal" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Arsenal" })).toBeVisible();
  await expect(page.getByText(/Arsenal have an? .*chance of/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who to root for" })).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-home.png` });
  // Skipping works too, and the choice sticks.
  await page.getByRole("button", { name: "Change club" }).click();
  await page.getByRole("button", { name: /Skip, show me the whole competition/ }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Which club do you follow?" })).toHaveCount(0);
  await expect(page.getByRole("table").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("replay plays, jumps between goals, and shows quakes", async ({ page }, info) => {
  const errors = watchErrors(page);
  await follow(page, "ARS");
  await page.goto("/replay");
  await expect(page).toHaveURL(new RegExp(REPLAY));
  await expect(page.getByRole("heading", { name: /final matchday, goal by goal/ })).toBeVisible();
  await expect(page.getByText("Not live.")).toBeVisible();
  const next = page.getByRole("button", { name: "Next goal" }).filter({ visible: true }).first();
  for (let i = 0; i < 4; i++) await next.click();
  await page.waitForTimeout(1500);
  if (info.project.name === "phone") await page.getByRole("tab", { name: /Goals/ }).click();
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

test("a replayed match: pitch, win chances, and every goal's ripple", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto(`${REPLAY}?t=97`);
  if (info.project.name === "phone") await page.getByRole("tab", { name: /Matches/ }).click();
  await page.getByRole("link", { name: /Athletic Club 2, Sporting CP 3/ }).click();
  await expect(page).toHaveURL(/\/match\/\d+\?t=97/);
  await expect(page.getByRole("img", { name: /Athletic Club 2, Sporting CP 3\. Full time/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Win chances during the match" })).toBeVisible();
  await expect(page.getByText("Alisson").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Back to the replay at 90\+/ })).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-replay-match.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("matchday view and a match page", async ({ page }, info) => {
  const errors = watchErrors(page);
  await follow(page, "ARS");
  await page.goto("/matchday");
  await expect(page.getByRole("heading", { level: 1, name: /Matchday/ })).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-matchday.png` });
  await page.locator('main a[href^="/match/"]').first().click();
  await expect(page.getByRole("heading", { name: "What this match decides" })).toBeVisible();
  await expect(page.getByRole("img", { name: /against|, / }).first()).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-match.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("team page", async ({ page }, info) => {
  const errors = watchErrors(page);
  await follow(page, "none");
  await page.goto("/");
  await page.getByRole("link", { name: "Arsenal" }).first().click();
  await expect(page).toHaveURL(/\/team\/ARS/);
  await expect(page.getByRole("heading", { name: "Where they could finish" })).toBeVisible();
  await page.getByRole("button", { name: "Follow this club" }).click();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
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

test("dark theme follows the device and the toggle", async ({ page }) => {
  await follow(page, "ARS");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Who to root for" })).toBeVisible();
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await bg()).toBe("rgb(15, 21, 18)");
  await page.getByRole("radio", { name: "Light" }).check({ force: true });
  expect(await bg()).toBe("rgb(245, 239, 227)");
  await page.reload();
  expect(await bg()).toBe("rgb(245, 239, 227)");
});

/** Every main page in the dark theme, each captured once it has fully loaded. */
const DARK: [string, string, string, string | null][] = [
  ["home-dark", "/", "Who to root for", "ARS"],
  ["pick-dark", "/", "Which club do you follow?", null],
  ["team-dark", "/team/ARS", "Where they could finish", "ARS"],
  ["match-dark", "/match/575292", "What this match decides", "ARS"],
  ["replay-match-dark", "/replay/ucl-2025-26-md8/match/551913", "Every goal's ripple", "ARS"],
  ["replay-dark", "/replay/ucl-2025-26-md8?t=60", "The table right now", "ARS"],
];
for (const [name, path, ready, club] of DARK) {
  test(`dark theme capture: ${name}`, async ({ page }, info) => {
    await follow(page, club);
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto(path);
    await expect(page.getByRole("heading", { name: ready }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.locator("main [role=status][aria-live=polite]")).toHaveCount(0);
    await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-${name}.png`, fullPage: name !== "replay-dark" });
  });
}

test("the 2024-25 replay", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "one capture is enough");
  await page.goto("/replay/ucl-2024-25-md8?t=60");
  await expect(page.getByRole("heading", { name: /2024-25 final matchday/ })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-replay-2024-25.png` });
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
  await page.goto("/match/1");
  await expect(page.getByRole("heading", { name: "That did not load" })).toBeVisible();
});

test("premier league table and a club", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem("pq.team.epl", "none"));
  await page.goto("/premier-league");
  await expect(page.getByRole("heading", { level: 1, name: /Premier League/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /Down/ })).toBeVisible();
  await noHorizontalScroll(page);
  await page.screenshot({ path: `${SHOTS}/${info.project.name}-premier-league.png` });
  await page.getByRole("link", { name: "Arsenal" }).first().click();
  await expect(page).toHaveURL(/\/premier-league\/team\/ARS/);
  await expect(page.getByRole("heading", { name: "Where they could finish" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Show all 38 matches/ })).toBeVisible();
  expect(errors).toEqual([]);
});
