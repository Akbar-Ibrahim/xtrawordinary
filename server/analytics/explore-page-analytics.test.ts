import assert from "node:assert/strict";
import test from "node:test";
import { EXPLORE_GAMES } from "@shared/explore-catalogue";
import type { AnalyticsEventRecord } from "@shared/schema";
import { buildExplorePageAnalytics } from "./explore-page-analytics";

function pageView(
  overrides: Partial<AnalyticsEventRecord> & Pick<AnalyticsEventRecord, "dedupeKey" | "visitorId" | "sessionId" | "route" | "occurredAt">,
): AnalyticsEventRecord {
  return {
    eventName: "page_view",
    ...overrides,
  };
}

test("Explore analytics groups canonical routes and counts views, visitors, and sessions", () => {
  const report = buildExplorePageAnalytics([
    pageView({
      dedupeKey: "maker-first",
      visitorId: "visitor-one",
      sessionId: "session-one",
      route: "/explore/word-maker?ignored=yes",
      occurredAt: "2026-10-01T10:00:00.000Z",
    }),
    pageView({
      dedupeKey: "maker-repeat",
      visitorId: "visitor-one",
      sessionId: "session-one",
      route: "/explore/word-maker/",
      occurredAt: "2026-10-01T10:01:00.000Z",
    }),
    pageView({
      dedupeKey: "maker-new-session",
      visitorId: "visitor-one",
      sessionId: "session-two",
      route: "/explore/word-maker",
      occurredAt: "2026-10-02T10:00:00.000Z",
    }),
    pageView({
      dedupeKey: "shell-alias",
      visitorId: "visitor-two",
      sessionId: "session-three",
      route: "/explore/deep-shell-words",
      occurredAt: "2026-10-02T10:00:00.000Z",
    }),
    pageView({
      dedupeKey: "explore-directory",
      visitorId: "visitor-three",
      sessionId: "session-six",
      route: "/explore",
      occurredAt: "2026-10-01T10:00:00.000Z",
    }),
    pageView({
      dedupeKey: "outside-range",
      visitorId: "visitor-three",
      sessionId: "session-four",
      route: "/explore/word-maker",
      occurredAt: "2026-09-30T23:59:59.000Z",
    }),
    pageView({
      dedupeKey: "unknown-route",
      visitorId: "visitor-four",
      sessionId: "session-five",
      route: "/explore/not-a-tool",
      occurredAt: "2026-10-01T10:00:00.000Z",
    }),
    {
      eventName: "game_start",
      visitorId: "visitor-five",
      sessionId: "session-six",
      dedupeKey: "not-a-page-view",
      route: "/explore/word-maker",
      gameSlug: "word-maker",
      gameMode: "timed",
      occurredAt: "2026-10-01T10:00:00.000Z",
    },
  ], "2026-10-01", "2026-10-02");

  const maker = report.pages.find((page) => page.route === "/explore/word-maker");
  assert.deepEqual(maker, {
    route: "/explore/word-maker",
    pageViews: 3,
    uniqueVisitors: 1,
    sessions: 2,
  });

  const shellWords = report.pages.find((page) => page.route === "/explore/shell-words");
  assert.deepEqual(shellWords, {
    route: "/explore/shell-words",
    pageViews: 1,
    uniqueVisitors: 1,
    sessions: 1,
  });
  assert.deepEqual(report.pages.find((page) => page.route === "/explore"), {
    route: "/explore",
    pageViews: 1,
    uniqueVisitors: 1,
    sessions: 1,
  });
  assert.equal(report.pages.length, EXPLORE_GAMES.length + 1);
  assert.equal(report.daily.length, (EXPLORE_GAMES.length + 1) * 2);
  assert.deepEqual(report.daily.find((day) =>
    day.date === "2026-10-01" && day.route === "/explore/word-maker"
  ), {
    date: "2026-10-01",
    route: "/explore/word-maker",
    pageViews: 2,
    uniqueVisitors: 1,
    sessions: 1,
  });
  assert.deepEqual(report.daily.find((day) =>
    day.date === "2026-10-02" && day.route === "/explore/word-maker"
  ), {
    date: "2026-10-02",
    route: "/explore/word-maker",
    pageViews: 1,
    uniqueVisitors: 1,
    sessions: 1,
  });
});
