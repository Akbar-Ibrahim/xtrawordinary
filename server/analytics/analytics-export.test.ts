import assert from "node:assert/strict";
import test from "node:test";
import { analyticsReportToCsv } from "./analytics-export";
import { buildAnalyticsReport } from "./analytics";

test("analytics CSV contains aggregate sections without raw identities", () => {
  const report = buildAnalyticsReport([{
    eventName: "game_start",
    visitorId: "private-visitor-id",
    sessionId: "private-session-id",
    dedupeKey: "private-dedupe-key",
    gameSlug: "word-fusion",
    gameMode: "timed",
    occurredAt: "2025-06-01T12:00:00.000Z",
  }, {
    eventName: "registration",
    visitorId: "private-visitor-id",
    sessionId: "private-session-id",
    dedupeKey: "private-registration",
    userId: 8675309,
    occurredAt: "2025-06-01T12:30:00.000Z",
  }, {
    eventName: "game_start",
    visitorId: "private-visitor-id",
    sessionId: "private-session-id",
    dedupeKey: "private-post-registration-start",
    userId: 8675309,
    gameSlug: "word-fusion",
    gameMode: "timed",
    occurredAt: "2025-06-01T12:35:00.000Z",
  }, {
    eventName: "game_completion",
    visitorId: "private-visitor-id",
    sessionId: "private-session-id",
    dedupeKey: "private-post-registration-completion",
    userId: 8675309,
    gameSlug: "word-fusion",
    gameMode: "timed",
    occurredAt: "2025-06-01T12:40:00.000Z",
  }, {
    eventName: "game_start",
    visitorId: "private-visitor-id",
    sessionId: "private-session-id",
    dedupeKey: "private-post-registration-untimed-start",
    userId: 8675309,
    gameSlug: "word-fusion",
    gameMode: "untimed",
    occurredAt: "2025-06-01T12:45:00.000Z",
  }, {
    eventName: "page_view",
    visitorId: "private-visitor-id",
    sessionId: "private-return",
    dedupeKey: "private-return-event",
    userId: 8675309,
    route: "/explore/word-extension",
    occurredAt: "2025-06-02T12:30:00.000Z",
  }], "2025-06-01", "2025-06-02", { gameSlug: "word-fusion", gameMode: "timed" });
  const csv = analyticsReportToCsv(report);
  const rows = csv.trim().split("\n").map((line) => line.split(","));

  assert.deepEqual(rows[0], [
    "section", "date", "game_slug", "game_mode", "metric", "current_value",
    "previous_value", "change_percent", "metric_scope", "route",
  ]);
  assert.match(csv, /summary/);
  assert.match(csv, /funnel/);
  assert.match(csv, /retention/);
  assert.match(csv, /registration_retention,2025-06-01,,,registeredUsers,1/);
  assert.match(csv, /registration_retention,2025-06-01,,,day1Returning,1/);
  assert.match(csv, /signup_to_play,2025-06-01,,,registeredUsers,1/);
  assert.match(csv, /signup_to_play,2025-06-01,,,firstGameStartSameSession,1/);
  assert.match(csv, /signup_to_play,2025-06-01,,,firstGameStartSameSession,1/);
  assert.match(csv, /signup_to_play,2025-06-01,,,firstGameStartLaterSessionWithin1Day,/);
  assert.match(csv, /signup_to_play_by_game,,word-fusion,timed,firstGameStartSameSession,1/);
  assert.match(csv, /signup_to_play_by_game,,word-fusion,timed,firstGameCompletionSameSession,1/);
  assert.match(csv, /signup_to_play_by_game,,word-fusion,untimed,firstGameStartSameSession,1/);
  assert.match(csv, /signup_to_play_by_game_mode_cohort,2025-06-01,word-fusion,timed,registeredUsers,1/);
  assert.match(csv, /signup_to_play_by_game_mode_cohort,2025-06-01,word-fusion,timed,firstGameStartSameSession,1/);
  assert.match(csv, /signup_to_play_by_game_mode_cohort,2025-06-01,word-fusion,untimed,firstGameStartSameSession,1/);
  assert.match(csv, /game_daily,2025-06-01,word-fusion,timed,starts,2,,,game_mode_day_breakdown/);
  assert.match(csv, /game_daily,2025-06-01,word-fusion,timed,completions,1,,,game_mode_day_breakdown/);
  assert.match(csv, /explore_page,,,,pageViews,1,,,explore_page,\/explore\/word-extension/);
  assert.match(csv, /explore_page_daily,2025-06-02,,,pageViews,1,,,explore_page_day,\/explore\/word-extension/);
  assert.match(csv, /audience,,,,firstObservedSessions,1,,,sitewide/);
  assert.match(csv, /audience,,,,subsequentSessions,1,,,sitewide/);
  assert.match(csv, /word-fusion/);
  assert.doesNotMatch(csv, /private-visitor-id|private-session-id|private-dedupe-key|8675309/);

  const rowFor = (section: string, metric: string) =>
    rows.find((row) => row[0] === section && row[4] === metric);
  assert.equal(rowFor("daily", "uniqueVisitors")?.[8], "sitewide");
  assert.equal(rowFor("daily", "gameStarts")?.[2], "word-fusion");
  assert.equal(rowFor("daily", "gameStarts")?.[3], "timed");
  assert.equal(rowFor("daily", "gameStarts")?.[8], "game_events_matching_filters");
  assert.equal(rowFor("funnel", "visitors")?.[8], "sitewide");
  assert.equal(rowFor("funnel", "gameStarters")?.[8], "game_events_matching_filters");
  assert.equal(
    rowFor("funnel", "visitorToGameStartRate")?.[8],
    "sitewide_and_game_events_matching_filters",
  );
  assert.equal(rowFor("retention", "cohortVisitors")?.[8], "sitewide");
  assert.equal(rowFor("signup_to_play", "registeredUsers")?.[8], "signup_cohort_all_games");
});