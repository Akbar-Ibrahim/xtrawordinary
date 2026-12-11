import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import type { AnalyticsGameDailyReport } from "@shared/schema";
import { AnalyticsGamesDailyBreakdown } from "./AnalyticsGamesDailyBreakdown";

test("daily game breakdown displays UTC rows and paginates large result sets", () => {
  const rows: AnalyticsGameDailyReport[] = Array.from({ length: 26 }, (_, index) => ({
    date: `2026-09-${String(index + 1).padStart(2, "0")}`,
    gameSlug: "word-fusion",
    gameMode: "timed",
    starts: 10,
    completions: 5,
    completionRate: 50,
  }));
  const html = renderToStaticMarkup(<AnalyticsGamesDailyBreakdown rows={rows} catalog={[]} />);

  assert.match(html, /Game activity by day \(UTC\)/);
  assert.match(html, /2026-09-01/);
  assert.match(html, /word-fusion/);
  assert.match(html, /Showing 1–25 of 26 daily groups/);
  assert.match(html, /aria-label="Next daily game activity page"/);
});
