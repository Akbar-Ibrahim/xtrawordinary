import assert from "node:assert/strict";
import test from "node:test";
import { drizzle } from "drizzle-orm/mysql2";
import type { AnalyticsEventRecord } from "@shared/schema";
import { buildAnalyticsReport } from "../analytics/analytics";
import { buildFirstSessionQuery, cleanupAnalyticsEvents, getAnalyticsReport, verifyAnalyticsPersistence } from "./analytics";

test("first-session query builds with real MySQL SQL aliases without a database", () => {
  const query = buildFirstSessionQuery(drizzle.mock()).toSQL();
  assert.match(query.sql, /min\(`occurred_at`\) as `first_occurred_at`/i);
  assert.match(query.sql, /`analytics_events`\.`occurred_at` = `first_occurred_at`/);
  assert.deepEqual(query.params, []);
});

function utcDateOffset(daysFromToday: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

function atUtcNoon(date: string): string {
  return `${date}T12:00:00.000Z`;
}

function fakeAnalyticsReportDb(
  events: AnalyticsEventRecord[],
  firstSeenRows: Array<{ visitorId: string; firstSeenAt: string }>,
) {
  let selectIndex = 0;
  const firstSessionByVisitor = new Map<string, { sessionId: string; occurredAt: number }>();
  for (const event of events) {
    const occurredAt = new Date(event.occurredAt).getTime();
    const current = firstSessionByVisitor.get(event.visitorId);
    if (!current || occurredAt < current.occurredAt
      || (occurredAt === current.occurredAt && event.sessionId.localeCompare(current.sessionId) < 0)) {
      firstSessionByVisitor.set(event.visitorId, { sessionId: event.sessionId, occurredAt });
    }
  }
  const firstSessionRows = [...firstSessionByVisitor].map(([visitorId, session]) => ({
    visitorId,
    sessionId: session.sessionId,
  }));

  return {
    select() {
      const queryIndex = selectIndex++;
      const query = {
        where(condition: unknown) {
          assert.ok(condition);
          return queryIndex === 2 ? query : Promise.resolve([]);
        },
        groupBy() {
          return queryIndex === 1 ? Promise.resolve(firstSeenRows) : query;
        },
        as(alias: string) {
          assert.equal(alias, "first_event_by_visitor");
          return { alias };
        },
        async innerJoin(subquery: { alias: string }) {
          assert.equal(subquery.alias, "first_event_by_visitor");
          return firstSessionRows;
        },
      };
      return {
        from() {
          if (queryIndex === 0) {
            return {
              async where(condition: unknown) {
                assert.ok(condition);
                return events;
              },
            };
          }
          return query;
        },
      };
    },
  };
}

test("verifies the persistent analytics table before production serves traffic", async () => {
  const calls: string[] = [];
  await verifyAnalyticsPersistence({
    select() {
      calls.push("select");
      return {
        from() {
          calls.push("from");
          return {
            async limit(value: number) {
              calls.push(`limit:${value}`);
              return [];
            },
          };
        },
      };
    },
  });

  assert.deepEqual(calls, ["select", "from", "limit:1"]);
});

test("surfaces a missing analytics table during startup verification", async () => {
  await assert.rejects(
    verifyAnalyticsPersistence({
      select() {
        return {
          from() {
            return {
              async limit() {
                throw new Error("Table 'analytics_events' doesn't exist");
              },
            };
          },
        };
      },
    }),
    /analytics_events/,
  );
});

test("MySQL analytics cleanup deletes events before the retention cutoff", async () => {
  let whereCalled = false;
  const removed = await cleanupAnalyticsEvents({
    delete() {
      return {
        async where(condition: unknown) {
          assert.ok(condition);
          whereCalled = true;
          return [{ affectedRows: 4 }];
        },
      };
    },
  });
  assert.equal(whereCalled, true);
  assert.equal(removed, 4);
});

test("MySQL reports registration cohorts from account-linked activity through Day 30", async () => {
  const cohortDate = utcDateOffset(-40);
  const day1 = utcDateOffset(-39);
  const day7 = utcDateOffset(-33);
  const day30 = utcDateOffset(-10);
  const events: AnalyticsEventRecord[] = [
    {
      eventName: "registration",
      visitorId: "registered-visitor",
      sessionId: "signup",
      dedupeKey: "mysql-signup",
      userId: 22,
      occurredAt: atUtcNoon(cohortDate),
    },
    {
      eventName: "page_view",
      visitorId: "registered-visitor",
      sessionId: "signup",
      dedupeKey: "mysql-explore-page",
      userId: 22,
      route: "/explore/word-extension",
      occurredAt: atUtcNoon(cohortDate),
    },
    {
      eventName: "page_view",
      visitorId: "registered-visitor",
      sessionId: "day-one",
      dedupeKey: "mysql-day-one",
      userId: 22,
      route: "/",
      occurredAt: atUtcNoon(day1),
    },
    {
      eventName: "game_start",
      visitorId: "registered-visitor",
      sessionId: "day-seven",
      dedupeKey: "mysql-day-seven",
      userId: 22,
      gameSlug: "word-fusion",
      gameMode: "timed",
      occurredAt: atUtcNoon(day7),
    },
    {
      eventName: "game_completion",
      visitorId: "registered-visitor",
      sessionId: "day-thirty",
      dedupeKey: "mysql-day-thirty",
      userId: 22,
      gameSlug: "word-fusion",
      gameMode: "timed",
      occurredAt: atUtcNoon(day30),
    },
  ];
  const firstSeenRows = [{ visitorId: "registered-visitor", firstSeenAt: atUtcNoon(cohortDate) }];
  const db = fakeAnalyticsReportDb(events, firstSeenRows);

  const report = await getAnalyticsReport(db, cohortDate, cohortDate);
  const memoryEquivalent = buildAnalyticsReport(events, cohortDate, cohortDate);
  assert.deepEqual(report.registrationRetention, memoryEquivalent.registrationRetention);
  assert.deepEqual(report.explorePages, memoryEquivalent.explorePages);
  assert.deepEqual(report.explorePagesDaily, memoryEquivalent.explorePagesDaily);
  assert.deepEqual(report.signupToPlay, memoryEquivalent.signupToPlay);
  assert.deepEqual(report.signupToPlayByGame, memoryEquivalent.signupToPlayByGame);
  assert.deepEqual(report.signupToPlayByGameCohort, memoryEquivalent.signupToPlayByGameCohort);
  assert.deepEqual(report.signupToPlay, [{
    cohortDate,
    registeredUsers: 1,
    firstGameStartSameSession: 0,
    firstGameStartLaterSessionWithin1Day: 0,
    firstGameStartLaterSessionWithin7Days: 1,
    firstGameStartLaterSessionWithin14Days: 1,
    firstGameStartLaterSessionWithin30Days: 1,
    firstGameCompletionSameSession: 0,
    firstGameCompletionLaterSessionWithin1Day: 0,
    firstGameCompletionLaterSessionWithin7Days: 0,
    firstGameCompletionLaterSessionWithin14Days: 0,
    firstGameCompletionLaterSessionWithin30Days: 1,
    medianMinutesToFirstGameStart: 7 * 24 * 60,
    medianMinutesToFirstGameCompletion: 30 * 24 * 60,
  }]);
  assert.deepEqual(report.registrationRetention, [{
    cohortDate,
    registeredUsers: 1,
    day1: 1,
    day7: 1,
    day30: 1,
  }]);
});

test("MySQL reports keep sitewide context stable under game and mode filters", async () => {
  const startDate = "2025-06-01";
  const endDate = "2025-06-07";
  const events: AnalyticsEventRecord[] = [
    {
      eventName: "page_view",
      visitorId: "sitewide-visitor",
      sessionId: "sitewide-session",
      dedupeKey: "sitewide-page",
      route: "/",
      occurredAt: atUtcNoon(startDate),
    },
    {
      eventName: "registration",
      visitorId: "timed-player",
      sessionId: "signup",
      dedupeKey: "signup",
      userId: 23,
      occurredAt: atUtcNoon(startDate),
    },
    {
      eventName: "game_start",
      visitorId: "timed-player",
      sessionId: "signup",
      dedupeKey: "timed-start",
      userId: 23,
      gameSlug: "word-fusion",
      gameMode: "timed",
      occurredAt: "2025-06-01T12:01:00.000Z",
    },
    {
      eventName: "page_view",
      visitorId: "timed-player",
      sessionId: "day-one",
      dedupeKey: "timed-return",
      userId: 23,
      route: "/",
      occurredAt: atUtcNoon("2025-06-02"),
    },
    {
      eventName: "game_start",
      visitorId: "untimed-player",
      sessionId: "untimed-session",
      dedupeKey: "untimed-start",
      gameSlug: "word-fusion",
      gameMode: "untimed",
      occurredAt: atUtcNoon(startDate),
    },
    {
      eventName: "game_start",
      visitorId: "other-game-player",
      sessionId: "other-game-session",
      dedupeKey: "other-game-start",
      gameSlug: "other-game",
      gameMode: "timed",
      occurredAt: atUtcNoon(startDate),
    },
  ];
  const firstSeenRows = [
    { visitorId: "sitewide-visitor", firstSeenAt: atUtcNoon(startDate) },
    { visitorId: "timed-player", firstSeenAt: atUtcNoon(startDate) },
    { visitorId: "untimed-player", firstSeenAt: atUtcNoon(startDate) },
    { visitorId: "other-game-player", firstSeenAt: atUtcNoon(startDate) },
  ];

  const filtered = await getAnalyticsReport(
    fakeAnalyticsReportDb(events, firstSeenRows),
    startDate,
    endDate,
    { gameSlug: "word-fusion", gameMode: "timed" },
  );
  const unfiltered = await getAnalyticsReport(
    fakeAnalyticsReportDb(events, firstSeenRows),
    startDate,
    endDate,
  );

  assert.equal(filtered.totals.uniqueVisitors, unfiltered.totals.uniqueVisitors);
  assert.equal(filtered.totals.sessions, unfiltered.totals.sessions);
  assert.equal(filtered.totals.registrations, unfiltered.totals.registrations);
  assert.deepEqual(filtered.audience, unfiltered.audience);
  assert.deepEqual(filtered.retention, unfiltered.retention);
  assert.deepEqual(filtered.registrationRetention, unfiltered.registrationRetention);
  assert.deepEqual(filtered.signupToPlay, unfiltered.signupToPlay);
  assert.equal(filtered.totals.gameStarts, 1);
  assert.equal(unfiltered.totals.gameStarts, 3);
  assert.equal(filtered.funnel.visitors, unfiltered.funnel.visitors);
  assert.equal(filtered.funnel.registrations, unfiltered.funnel.registrations);
  assert.equal(filtered.funnel.gameStarters, 1);
  assert.equal(unfiltered.funnel.gameStarters, 3);
});