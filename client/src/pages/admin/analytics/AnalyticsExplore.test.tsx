import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { buildAnalyticsReport } from "../../../../../server/analytics/analytics";
import { AnalyticsExplore } from "./AnalyticsExplore";

test("Explore analytics shows page totals and selectable daily detail", () => {
  const report = buildAnalyticsReport([{
    eventName: "page_view",
    visitorId: "visitor-one",
    sessionId: "session-one",
    dedupeKey: "explore-view-one",
    route: "/explore/word-extension",
    occurredAt: "2026-12-09T10:00:00.000Z",
  }], "2026-12-09", "2026-12-09");
  const html = renderToStaticMarkup(
    <AnalyticsExplore
      pages={report.explorePages.filter((page) => page.route === "/explore/word-extension")}
      dailyPages={report.explorePagesDaily.filter((day) => day.route === "/explore/word-extension")}
    />,
  );

  assert.match(html, /Visits by Explore page/);
  assert.match(html, /Explore Word Extension/);
  assert.match(html, /\/explore\/word-extension/);
  assert.match(html, /aria-label="Explore page for daily breakdown"/);
  assert.match(html, /2026-12-09/);
  assert.match(html, /analytics-explore-page-row/);
});
