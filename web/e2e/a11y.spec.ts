import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  ["/", "Who to root for"],
  ["/replay/ucl-2025-26-md8?t=60", "The table right now"],
  ["/replay/ucl-2025-26-md8/match/551913", "Every goal's ripple"],
  ["/matchday", "Matchday"],
  ["/team/ARS", "Where they could finish"],
  ["/quake/ucl-2025-26-md8-60", "Every club it moved"],
  ["/how-it-works", "Tiebreakers"],
  ["/premier-league", "Which club do you follow?"],
] as const;

for (const scheme of ["light", "dark"] as const)
for (const [path, ready] of PAGES) {
  test(`no serious accessibility violations on ${path} (${scheme})`, async ({ page }) => {
    // Scan the settled page: with reduced motion, flares and fades end at once.
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript(() => {
      localStorage.setItem("pq.team.ucl", "ARS");
      localStorage.removeItem("pq.team.epl");
    });
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.getByText(ready).filter({ visible: true }).first()).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const serious = results.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(" ")}`);
    expect(serious).toEqual([]);
  });
}
