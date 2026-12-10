import { expect, test } from "@playwright/test";

/** The live Matchday view, fed the real 2025-26 final matchday at minute 60
 * as if it were happening now (the live feed is mocked; nothing is on today). */
test("live matchday chaos view", async ({ page, request }, info) => {
  const bundle = await (await request.get("/api/replays/ucl-2025-26-md8")).json();
  const t = 60;
  let frame = bundle.frames[0];
  for (const f of bundle.frames) if (f.t <= t) frame = f;
  const clock = (x: number) => `${Math.floor(45 + (x - bundle.half_time))}'`;
  const overview = {
    league: { key: "ucl", name: "Champions League", season: "2025-26" },
    tiers: bundle.tiers,
    teams: bundle.teams,
    table: frame.table.map((r: { team: number }) => ({ ...r, odds: frame.odds[String(r.team)] })),
    matchday: 8,
    matchdays_played: 7,
    matchdays_total: 8,
    any_live: true,
    awaiting_results: false,
    next_kickoff: null,
    fixtures: bundle.matches.map((m: { id: number; home: number; away: number }) => ({
      id: m.id,
      matchday: 8,
      utc: bundle.kickoff_utc,
      home: m.home,
      away: m.away,
      status: "LIVE",
      score: frame.scores[String(m.id)],
      clock: clock(t),
      t,
      probs: frame.match_odds[String(m.id)] ?? null,
      stakes: [],
    })),
    updated_at: new Date().toISOString(),
    sims: bundle.sims,
    stale: false,
    complete: false,
  };
  const quakes = bundle.quakes.filter((q: { t: number }) => q.t <= t).reverse();
  await page.route("**/api/ucl/overview", (r) => r.fulfill({ json: overview }));
  await page.route("**/api/ucl/quakes**", (r) => r.fulfill({ json: { quakes } }));

  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/matchday");
  await expect(page.getByText("Live now")).toBeVisible();
  if (info.project.name === "phone") {
    await page.getByRole("tab", { name: /Matches/ }).click();
  }
  await expect(page.getByText("18 matches")).toBeVisible();
  await page.screenshot({ path: `../docs/screenshots/${info.project.name}-live.png` });
  if (info.project.name === "phone") await page.getByRole("tab", { name: /Quakes/ }).click();
  await expect(page.getByRole("link", { name: /Schjelderup/ }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
