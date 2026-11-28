import assert from "node:assert/strict";
import test from "node:test";
import type { AnalyticsEventRecord } from "@shared/schema";
import { buildAnalyticsReport } from "./analytics";
import {
  buildSignupToPlayByGameAndMode,
  buildSignupToPlayByGameModeAndCohort,
  buildSignupToPlayCohorts,
} from "./signup-to-play";

function event(
  eventName: AnalyticsEventRecord["eventName"],
  userId: number,
  sessionId: string,
  occurredAt: string,
): AnalyticsEventRecord {
  return {
    eventName,
    userId,
    visitorId: `visitor-${userId}`,
    sessionId,
    dedupeKey: `${eventName}-${userId}-${occurredAt}`,
    occurredAt,
    ...(eventName === "game_start" || eventName === "game_completion"
      ? { gameSlug: "word-fusion", gameMode: "timed" }
      : {}),
  };
}

test("signup-to-play cohorts count first starts and completions by elapsed time and session", () => {
  const events: AnalyticsEventRecord[] = [
    event("registration", 1, "signup-1", "2025-06-01T10:00:00.000Z"),
    event("registration", 2, "signup-2", "2025-06-01T12:00:00.000Z"),
    event("game_start", 1, "signup-1", "2025-06-01T10:10:00.000Z"),
    event("game_start", 2, "later-2", "2025-06-02T11:00:00.000Z"),
    event("game_start", 2, "later-2", "2025-06-03T11:00:00.000Z"),
    event("game_completion", 1, "signup-1", "2025-06-01T10:20:00.000Z"),
    event("game_completion", 2, "later-2", "2025-06-08T14:00:00.000Z"),
  ];

  assert.deepEqual(
    buildSignupToPlayCohorts(events, "2025-06-01", "2025-06-01", Date.parse("2025-07-02T00:00:00.000Z")),
    [{
      cohortDate: "2025-06-01",
      registeredUsers: 2,
      firstGameStartSameSession: 1,
      firstGameStartLaterSessionWithin1Day: 1,
      firstGameStartLaterSessionWithin7Days: 1,
      firstGameStartLaterSessionWithin14Days: 1,
      firstGameStartLaterSessionWithin30Days: 1,
      firstGameCompletionSameSession: 1,
      firstGameCompletionLaterSessionWithin1Day: 0,
      firstGameCompletionLaterSessionWithin7Days: 0,
      firstGameCompletionLaterSessionWithin14Days: 1,
      firstGameCompletionLaterSessionWithin30Days: 1,
      medianMinutesToFirstGameStart: 695,
      medianMinutesToFirstGameCompletion: 5110,
    }],
  );
});

test("signup-to-play hides immature windows while keeping observed same-session counts", () => {
  const events: AnalyticsEventRecord[] = [
    event("registration", 7, "signup-7", "2025-07-01T10:00:00.000Z"),
    event("game_start", 7, "signup-7", "2025-07-01T10:10:00.000Z"),
  ];
  const [cohort] = buildSignupToPlayCohorts(
    events,
    "2025-07-01",
    "2025-07-01",
    Date.parse("2025-07-01T10:30:00.000Z"),
  );

  assert.equal(cohort.firstGameStartSameSession, 1);
  assert.equal(cohort.firstGameStartLaterSessionWithin1Day, null);
  assert.equal(cohort.firstGameStartLaterSessionWithin7Days, null);
  assert.equal(cohort.firstGameStartLaterSessionWithin14Days, null);
  assert.equal(cohort.firstGameStartLaterSessionWithin30Days, null);
  assert.equal(cohort.medianMinutesToFirstGameStart, null);
  assert.equal(cohort.firstGameCompletionSameSession, 0);
});

test("signup-to-play excludes pre-registration play and only emits aggregates", () => {
  const events: AnalyticsEventRecord[] = [
    event("game_start", 9, "before-signup", "2025-06-01T09:00:00.000Z"),
    event("registration", 9, "signup-9", "2025-06-01T10:00:00.000Z"),
  ];
  const [cohort] = buildSignupToPlayCohorts(
    events,
    "2025-06-01",
    "2025-06-01",
    Date.parse("2025-08-01T00:00:00.000Z"),
  );

  assert.equal(cohort.firstGameStartSameSession, 0);
  assert.equal(cohort.firstGameStartLaterSessionWithin30Days, 0);
  assert.equal("userId" in cohort, false);
});

test("signup-to-play remains product-wide when a game filter is selected", () => {
  const registration = event("registration", 12, "signup-12", "2025-06-01T10:00:00.000Z");
  const otherGameStart: AnalyticsEventRecord = {
    ...event("game_start", 12, "later-12", "2025-06-02T10:00:00.000Z"),
    gameSlug: "word-roots",
  };
  const report = buildAnalyticsReport(
    [registration, otherGameStart],
    "2025-06-01",
    "2025-06-01",
    { gameSlug: "word-fusion" },
  );

  assert.equal(report.totals.gameStarts, 0);
  assert.equal(report.signupToPlay[0].firstGameStartLaterSessionWithin1Day, 1);
  assert.equal(report.signupToPlayByGame[0].gameSlug, "word-roots");
  assert.equal(report.signupToPlayByGame[0].firstGameStartLaterSessionWithin1Day, 1);
});

test("signup-to-play by game counts each user's first activity per game with shared cohort timing rules", () => {
  const events: AnalyticsEventRecord[] = [
    event("registration", 1, "signup-1", "2025-06-01T10:00:00.000Z"),
    event("registration", 2, "signup-2", "2025-06-01T12:00:00.000Z"),
    { ...event("game_start", 1, "signup-1", "2025-06-01T10:05:00.000Z"), gameSlug: "word-fusion" },
    { ...event("game_start", 1, "later-1", "2025-06-01T10:15:00.000Z"), gameSlug: "word-fusion" },
    { ...event("game_start", 1, "later-1", "2025-06-01T14:00:00.000Z"), gameSlug: "word-roots" },
    { ...event("game_start", 2, "later-2", "2025-06-03T12:00:00.000Z"), gameSlug: "word-fusion" },
    { ...event("game_completion", 1, "later-1", "2025-06-02T10:00:00.000Z"), gameSlug: "word-fusion" },
    { ...event("game_completion", 2, "later-2", "2025-06-09T12:00:00.000Z"), gameSlug: "word-fusion" },
    { ...event("game_completion", 3, "later-3", "2025-06-02T10:00:00.000Z"), gameSlug: "outside-range" },
    event("registration", 3, "signup-3", "2025-05-31T10:00:00.000Z"),
  ];

  const result = buildSignupToPlayByGameAndMode(
    events,
    "2025-06-01",
    "2025-06-01",
    Date.parse("2025-07-02T00:00:00.000Z"),
  );

  assert.deepEqual(result, [
    {
      gameSlug: "word-fusion",
      gameMode: "timed",
      registeredUsers: 2,
      firstGameStartSameSession: 1,
      firstGameStartLaterSessionWithin1Day: 0,
      firstGameStartLaterSessionWithin7Days: 1,
      firstGameStartLaterSessionWithin14Days: 1,
      firstGameStartLaterSessionWithin30Days: 1,
      firstGameCompletionSameSession: 0,
      firstGameCompletionLaterSessionWithin1Day: 1,
      firstGameCompletionLaterSessionWithin7Days: 1,
      firstGameCompletionLaterSessionWithin14Days: 2,
      firstGameCompletionLaterSessionWithin30Days: 2,
      medianMinutesToFirstGameStart: 1443,
      medianMinutesToFirstGameCompletion: 6480,
    },
    {
      gameSlug: "word-roots",
      gameMode: "timed",
      registeredUsers: 2,
      firstGameStartSameSession: 0,
      firstGameStartLaterSessionWithin1Day: 1,
      firstGameStartLaterSessionWithin7Days: 1,
      firstGameStartLaterSessionWithin14Days: 1,
      firstGameStartLaterSessionWithin30Days: 1,
      firstGameCompletionSameSession: 0,
      firstGameCompletionLaterSessionWithin1Day: 0,
      firstGameCompletionLaterSessionWithin7Days: 0,
      firstGameCompletionLaterSessionWithin14Days: 0,
      firstGameCompletionLaterSessionWithin30Days: 0,
      medianMinutesToFirstGameStart: 240,
      medianMinutesToFirstGameCompletion: null,
    },
  ]);
  assert.equal("userId" in result[0], false);
});

test("signup-to-play by game hides immature later-session windows but keeps same-session activity", () => {
  const events = [
    event("registration", 4, "signup-4", "2025-07-01T10:00:00.000Z"),
    { ...event("game_start", 4, "signup-4", "2025-07-01T10:10:00.000Z"), gameSlug: "word-fusion" },
  ];
  const [game] = buildSignupToPlayByGameAndMode(
    events,
    "2025-07-01",
    "2025-07-01",
    Date.parse("2025-07-01T10:30:00.000Z"),
  );
  assert.equal(game.firstGameStartSameSession, 1);
  assert.equal(game.firstGameStartLaterSessionWithin1Day, null);
  assert.equal(game.firstGameStartLaterSessionWithin30Days, null);
  assert.equal(game.medianMinutesToFirstGameStart, null);
});

test("signup-to-play splits first starts and completions by game mode", () => {
  const events: AnalyticsEventRecord[] = [
    event("registration", 1, "signup-1", "2025-06-01T10:00:00.000Z"),
    event("registration", 2, "signup-2", "2025-06-01T10:00:00.000Z"),
    event("registration", 3, "signup-3", "2025-06-01T10:00:00.000Z"),
    { ...event("game_start", 1, "signup-1", "2025-06-01T10:10:00.000Z"), gameMode: "timed" },
    { ...event("game_start", 1, "later-1", "2025-06-01T10:15:00.000Z"), gameMode: "timed" },
    { ...event("game_start", 1, "later-1", "2025-06-01T11:00:00.000Z"), gameMode: "untimed" },
    { ...event("game_start", 2, "later-2", "2025-06-03T10:00:00.000Z"), gameMode: "custom" },
    { ...event("game_completion", 1, "signup-1", "2025-06-01T10:20:00.000Z"), gameMode: "timed" },
    { ...event("game_completion", 1, "later-1", "2025-06-01T11:10:00.000Z"), gameMode: "untimed" },
  ];

  const result = buildSignupToPlayByGameAndMode(
    events,
    "2025-06-01",
    "2025-06-01",
    Date.parse("2025-07-02T00:00:00.000Z"),
  );
  const byMode = new Map(result.map((entry) => [entry.gameMode, entry]));

  assert.deepEqual([...byMode.keys()], ["custom", "timed", "untimed"]);
  assert.equal(byMode.get("timed")?.registeredUsers, 3);
  assert.equal(byMode.get("timed")?.firstGameStartSameSession, 1);
  assert.equal(byMode.get("timed")?.firstGameStartLaterSessionWithin1Day, 0);
  assert.equal(byMode.get("timed")?.medianMinutesToFirstGameStart, 10);
  assert.equal(byMode.get("timed")?.firstGameCompletionSameSession, 1);
  assert.equal(byMode.get("timed")?.medianMinutesToFirstGameCompletion, 20);
  assert.equal(byMode.get("untimed")?.firstGameStartLaterSessionWithin1Day, 1);
  assert.equal(byMode.get("untimed")?.medianMinutesToFirstGameStart, 60);
  assert.equal(byMode.get("untimed")?.firstGameCompletionLaterSessionWithin1Day, 1);
  assert.equal(byMode.get("untimed")?.medianMinutesToFirstGameCompletion, 70);
  assert.equal(byMode.get("custom")?.firstGameStartLaterSessionWithin7Days, 1);
  assert.equal("userId" in result[0], false);
});

test("signup-to-play by game mode separates signup dates and uses each cohort denominator", () => {
  const events: AnalyticsEventRecord[] = [
    event("registration", 20, "signup-20", "2025-06-01T10:00:00.000Z"),
    event("registration", 21, "signup-21", "2025-06-01T11:00:00.000Z"),
    event("registration", 22, "signup-22", "2025-06-02T10:00:00.000Z"),
    { ...event("game_start", 20, "signup-20", "2025-06-01T10:10:00.000Z"), gameSlug: "word-fusion", gameMode: "timed" },
    { ...event("game_completion", 20, "signup-20", "2025-06-01T10:20:00.000Z"), gameSlug: "word-fusion", gameMode: "timed" },
    { ...event("game_start", 20, "later-20", "2025-06-02T10:00:00.000Z"), gameSlug: "word-fusion", gameMode: "untimed" },
    { ...event("game_start", 22, "later-22", "2025-06-04T10:00:00.000Z"), gameSlug: "word-fusion", gameMode: "timed" },
  ];

  const result = buildSignupToPlayByGameModeAndCohort(
    events,
    "2025-06-01",
    "2025-06-02",
    Date.parse("2025-07-02T00:00:00.000Z"),
  );
  const byCohortAndMode = new Map(result.map((row) => [`${row.cohortDate}-${row.gameMode}`, row]));

  assert.equal(result.length, 3);
  assert.equal(byCohortAndMode.get("2025-06-01-timed")?.registeredUsers, 2);
  assert.equal(byCohortAndMode.get("2025-06-01-timed")?.firstGameStartSameSession, 1);
  assert.equal(byCohortAndMode.get("2025-06-01-timed")?.firstGameCompletionSameSession, 1);
  assert.equal(byCohortAndMode.get("2025-06-01-timed")?.medianMinutesToFirstGameStart, 10);
  assert.equal(byCohortAndMode.get("2025-06-01-untimed")?.registeredUsers, 2);
  assert.equal(byCohortAndMode.get("2025-06-01-untimed")?.firstGameStartLaterSessionWithin1Day, 1);
  assert.equal(byCohortAndMode.get("2025-06-02-timed")?.registeredUsers, 1);
  assert.equal(byCohortAndMode.get("2025-06-02-timed")?.firstGameStartLaterSessionWithin1Day, 0);
  assert.equal(byCohortAndMode.get("2025-06-02-timed")?.firstGameStartLaterSessionWithin7Days, 1);
  assert.equal("userId" in result[0], false);
});

test("signup-to-play by game mode cohort hides immature windows and retains same-session counts", () => {
  const events: AnalyticsEventRecord[] = [
    event("registration", 30, "signup-30", "2025-07-01T10:00:00.000Z"),
    { ...event("game_start", 30, "signup-30", "2025-07-01T10:10:00.000Z"), gameSlug: "word-fusion" },
  ];
  const [cohortGame] = buildSignupToPlayByGameModeAndCohort(
    events,
    "2025-07-01",
    "2025-07-01",
    Date.parse("2025-07-01T10:30:00.000Z"),
  );

  assert.equal(cohortGame.firstGameStartSameSession, 1);
  assert.equal(cohortGame.firstGameStartLaterSessionWithin1Day, null);
  assert.equal(cohortGame.firstGameStartLaterSessionWithin30Days, null);
  assert.equal(cohortGame.medianMinutesToFirstGameStart, null);
});
