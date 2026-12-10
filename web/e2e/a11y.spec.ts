import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  ["/", "The table"],
  ["/replay/ucl-2025-26-md8?t=60", "Live table"],
  ["/matchday", "Matchday"],
  ["/team/ARS", "Where they finish"],
  ["/quake/ucl-2025-26-md8-60", "Every team it moved"],
  ["/how-it-works", "Tiebreakers"],
  ["/premier-league", "Title, Europe"],
] as const;

for (const [path, ready] of PAGES) {
  test(`no serious accessibility violations on ${path}`, async ({ page }) => {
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
