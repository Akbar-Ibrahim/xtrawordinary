import test from "node:test";
import assert from "node:assert/strict";
import type { AnalyticsEventRecord } from "@shared/schema";
import { MemStorage } from "../mem-storage";
import { parseAnalyticsFilters, registerAnalyticsRoutes } from "../routes/analytics.routes";
import { requireAdmin } from "../auth";
import { analyticsRetentionDays, DEFAULT_ANALYTICS_RETENTION_DAYS } from "./analytics";

function utcDateOffset(daysFromToday: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + daysFromToday);
  return date.toISOString().slice(0, 10);
}

function atUtcNoon(date: string): string {
  return `${date}T12:00:00.000Z`;
}

test("analytics deduplicates retried events", async () => {
  const storage = new MemStorage();
  const event = {
    eventName: "page_view" as const,
    visitorId: "guest-1",
    sessionId: "session-1",
    dedupeKey: "event-1",
    route: "/",
    occurredAt: "2026-08-27T10:00:00.000Z",
  };

  await storage.recordAnalyticsEvent(event);
  await storage.recordAnalyticsEvent(event);
  const report = await storage.getAnalyticsReport("2026-08-27", "2026-08-27");

  assert.equal(report.totals.uniqueVisitors, 1);
  assert.equal(report.uniqueVisitorsInRetainedHistory, 1);
  assert.equal(report.totals.sessions, 1);
});

test("analytics groups guest traffic and game engagement by UTC day and mode", async () => {
  const storage = new MemStorage();
  const events = [
    { eventName: "page_view" as const, visitorId: "guest-1", sessionId: "session-1", dedupeKey: "pv-1", route: "/", occurredAt: "2026-08-26T23:59:59.000Z" },
    { eventName: "page_view" as const, visitorId: "guest-1", sessionId: "session-2", dedupeKey: "pv-2", route: "/game/word-fusion", occurredAt: "2026-08-27T00:00:00.000Z" },
    { eventName: "game_start" as const, visitorId: "guest-1", sessionId: "session-2", dedupeKey: "start-1", gameSlug: "word-fusion", gameMode: "timed", occurredAt: "2026-08-27T00:01:00.000Z" },
    { eventName: "game_start" as const, visitorId: "guest-2", sessionId: "session-3", dedupeKey: "start-2", gameSlug: "word-fusion", gameMode: "timed", occurredAt: "2026-08-27T00:02:00.000Z" },
    { eventName: "game_completion" as const, visitorId: "guest-1", sessionId: "session-2", dedupeKey: "complete-1", gameSlug: "word-fusion", gameMode: "timed", occurredAt: "2026-08-27T00:03:00.000Z" },
    { eventName: "registration" as const, visitorId: "guest-1", sessionId: "session-2", dedupeKey: "registration-1", userId: 42, occurredAt: "2026-08-27T00:04:00.000Z" },
  ];
  for (const event of events) await storage.recordAnalyticsEvent(event);

  const report = await storage.getAnalyticsReport("2026-08-26", "2026-08-27");
  assert.deepEqual(report.daily.map((day) => ({
    date: day.date,
    visitors: day.uniqueVisitors,
    sessions: day.sessions,
    starts: day.gameStarts,
    completions: day.gameCompletions,
    registrations: day.registrations,
  })), [
    { date: "2026-08-26", visitors: 1, sessions: 1, starts: 0, completions: 0, registrations: 0 },
    { date: "2026-08-27", visitors: 2, sessions: 2, starts: 2, completions: 1, registrations: 1 },
  ]);
  assert.equal(report.totals.uniqueVisitors, 2);
  assert.equal(report.totals.sessions, 3);
  assert.deepEqual(report.games, [{
    gameSlug: "word-fusion",
    gameMode: "timed",
    starts: 2,
    completions: 1,
    completionRate: 50,
  }]);
});

test("analytics breaks game starts and completions down by UTC date, game, and mode", async () => {
  const storage = new MemStorage();
  const events = [
    { eventName: "game_start" as const, visitorId: "visitor-1", sessionId: "session-1", dedupeKey: "daily-start-1", gameSlug: "word-fusion", gameMode: "timed", occurredAt: "2026-08-26T10:00:00.000Z" },
    { eventName: "game_completion" as const, visitorId: "visitor-1", sessionId: "session-1", dedupeKey: "daily-completion-1", gameSlug: "word-fusion", gameMode: "timed", occurredAt: "2026-08-26T10:05:00.000Z" },
    { eventName: "game_start" as const, visitorId: "visitor-2", sessionId: "session-2", dedupeKey: "daily-start-2", gameSlug: "word-fusion", gameMode: "timed", occurredAt: "2026-08-27T11:00:00.000Z" },
    { eventName: "game_start" as const, visitorId: "visitor-3", sessionId: "session-3", dedupeKey: "daily-start-3", gameSlug: "word-fusion", gameMode: "untimed", occurredAt: "2026-08-27T12:00:00.000Z" },
  ];
  for (const event of events) await storage.recordAnalyticsEvent(event);

  const report = await storage.getAnalyticsReport("2026-08-26", "2026-08-27");
  const timedReport = await storage.getAnalyticsReport("2026-08-26", "2026-08-27", {
    gameSlug: "word-fusion",
    gameMode: "timed",
  });

  assert.deepEqual(report.gamesDaily, [
    { date: "2026-08-27", gameSlug: "word-fusion", gameMode: "timed", starts: 1, completions: 0, completionRate: 0 },
    { date: "2026-08-27", gameSlug: "word-fusion", gameMode: "untimed", starts: 1, completions: 0, completionRate: 0 },
    { date: "2026-08-26", gameSlug: "word-fusion", gameMode: "timed", starts: 1, completions: 1, completionRate: 100 },
  ]);
  assert.deepEqual(timedReport.gamesDaily.map(({ date, gameMode }) => ({ date, gameMode })), [
    { date: "2026-08-27", gameMode: "timed" },
    { date: "2026-08-26", gameMode: "timed" },
  ]);
});

test("Explore page analytics follow the selected dates and ignore game filters", async () => {
  const storage = new MemStorage();
  const events = [
    { eventName: "page_view" as const, visitorId: "visitor-one", sessionId: "session-one", dedupeKey: "explore-one", route: "/explore/word-extension", occurredAt: "2026-08-26T10:00:00.000Z" },
    { eventName: "page_view" as const, visitorId: "visitor-one", sessionId: "session-one", dedupeKey: "explore-repeat", route: "/explore/word-extension", occurredAt: "2026-08-26T10:01:00.000Z" },
    { eventName: "page_view" as const, visitorId: "visitor-two", sessionId: "session-two", dedupeKey: "explore-next-day", route: "/explore/word-extension", occurredAt: "2026-08-27T10:00:00.000Z" },
  ];
  for (const event of events) await storage.recordAnalyticsEvent(event);

  const report = await storage.getAnalyticsReport("2026-08-26", "2026-08-26", {
    gameSlug: "word-fusion",
    gameMode: "timed",
  });

  assert.deepEqual(report.explorePages.find((page) => page.route === "/explore/word-extension"), {
    route: "/explore/word-extension",
    pageViews: 2,
    uniqueVisitors: 1,
    sessions: 1,
  });
  assert.deepEqual(report.explorePagesDaily.filter((day) => day.route === "/explore/word-extension"), [{
    date: "2026-08-26",
    route: "/explore/word-extension",
    pageViews: 2,
    uniqueVisitors: 1,
    sessions: 1,
  }]);
});

test("analytics derives activation, audience, retention, comparisons, and game filters", async () => {
  const storage = new MemStorage();
  const events = [
    { eventName: "page_view" as const, visitorId: "returning", sessionId: "old-session", dedupeKey: "old-page", route: "/", occurredAt: "2025-05-31T10:00:00.000Z" },
    { eventName: "page_view" as const, visitorId: "older-visitor", sessionId: "older-session", dedupeKey: "older-page", route: "/", occurredAt: "2025-01-01T10:00:00.000Z" },
    { eventName: "page_view" as const, visitorId: "returning", sessionId: "return-session", dedupeKey: "return-page", route: "/", occurredAt: "2025-06-01T10:00:00.000Z" },
    { eventName: "page_view" as const, visitorId: "new-player", sessionId: "new-session", dedupeKey: "new-page", route: "/", occurredAt: "2025-06-01T10:01:00.000Z" },
    { eventName: "registration" as const, visitorId: "new-player", sessionId: "new-session", dedupeKey: "new-reg", userId: 7, occurredAt: "2025-06-01T10:02:00.000Z" },
    { eventName: "game_start" as const, visitorId: "new-player", sessionId: "new-session", dedupeKey: "new-start", userId: 7, gameSlug: "word-fusion", gameMode: "timed", occurredAt: "2025-06-01T10:03:00.000Z" },
    { eventName: "game_start" as const, visitorId: "returning", sessionId: "return-session", dedupeKey: "return-start", gameSlug: "other-game", gameMode: "timed", occurredAt: "2025-06-01T10:04:00.000Z" },
    { eventName: "game_completion" as const, visitorId: "new-player", sessionId: "new-session", dedupeKey: "new-complete", userId: 7, gameSlug: "word-fusion", gameMode: "timed", occurredAt: "2025-06-01T10:05:00.000Z" },
    { eventName: "game_start" as const, visitorId: "other-game-only", sessionId: "other-game-session", dedupeKey: "other-game-start", gameSlug: "other-game", gameMode: "timed", occurredAt: "2025-06-01T10:06:00.000Z" },
    { eventName: "game_start" as const, visitorId: "untimed-only", sessionId: "untimed-session", dedupeKey: "untimed-start", gameSlug: "word-fusion", gameMode: "untimed", occurredAt: "2025-06-01T10:07:00.000Z" },
    { eventName: "page_view" as const, visitorId: "new-player", sessionId: "day-one", dedupeKey: "day-one", route: "/", occurredAt: "2025-06-02T10:00:00.000Z" },
    { eventName: "page_view" as const, visitorId: "new-player", sessionId: "day-seven", dedupeKey: "day-seven", route: "/", occurredAt: "2025-06-08T10:00:00.000Z" },
    { eventName: "page_view" as const, visitorId: "new-player", sessionId: "day-thirty", dedupeKey: "day-thirty", route: "/", occurredAt: "2025-07-01T10:00:00.000Z" },
  ];
  for (const event of events) await storage.recordAnalyticsEvent(event);

  const report = await storage.getAnalyticsReport("2025-06-01", "2025-06-07", {
    gameSlug: "word-fusion",
    gameMode: "timed",
  });
  const unfilteredReport = await storage.getAnalyticsReport("2025-06-01", "2025-06-07");
  assert.deepEqual(report.filters, { gameSlug: "word-fusion", gameMode: "timed" });
  assert.equal(report.totals.uniqueVisitors, 4);
  assert.equal(report.totals.sessions, 5);
  assert.equal(report.uniqueVisitorsInRetainedHistory, 5);
  assert.equal(report.totals.gameStarts, 1);
  assert.equal(report.totals.gameCompletions, 1);
  assert.equal(report.funnel.gameStarters, 1);
  assert.equal(report.funnel.gameCompleters, 1);
  assert.equal(report.funnel.visitors, 4);
  assert.equal(report.funnel.registrations, 1);
  assert.equal(report.funnel.visitorToGameStartRate, 25);
  assert.equal(report.funnel.visitorToRegistrationRate, 25);
  assert.equal(report.funnel.postRegistrationPlayers, 1);
  assert.equal(report.funnel.registrationToPlayRate, 100);
  assert.equal(unfilteredReport.totals.gameStarts, 4);
  assert.equal(unfilteredReport.totals.uniqueVisitors, report.totals.uniqueVisitors);
  assert.equal(unfilteredReport.totals.sessions, report.totals.sessions);
  assert.equal(unfilteredReport.totals.registrations, report.totals.registrations);
  assert.deepEqual(unfilteredReport.audience, report.audience);
  assert.deepEqual(unfilteredReport.retention, report.retention);
  assert.deepEqual(unfilteredReport.registrationRetention, report.registrationRetention);
  assert.deepEqual(unfilteredReport.signupToPlay, report.signupToPlay);
  assert.deepEqual(report.audience, {
    newVisitors: 3,
    returningVisitors: 1,
    firstObservedSessions: 3,
    subsequentSessions: 2,
    returningVisitorRate: 25,
  });
  assert.deepEqual(report.retention, [{
    cohortDate: "2025-06-01",
    visitors: 3,
    day1: 1,
    day7: 1,
    day30: 1,
  }]);
  assert.deepEqual(report.games.map((game) => game.gameSlug), ["word-fusion"]);
  assert.equal(report.comparison.uniqueVisitors.previous, 1);
});

test("registration retention counts authenticated account returns on UTC milestone days", async () => {
  const storage = new MemStorage();
  const cohortDate = utcDateOffset(-40);
  const day1 = utcDateOffset(-39);
  const day7 = utcDateOffset(-33);
  const day30 = utcDateOffset(-10);
  const yesterday = utcDateOffset(-1);
  const today = utcDateOffset(0);
  const events: AnalyticsEventRecord[] = [
    {
      eventName: "page_view",
      visitorId: "returning-visitor",
      sessionId: "before-signup",
      dedupeKey: "before-signup",
      route: "/",
      occurredAt: atUtcNoon(utcDateOffset(-41)),
    },
    {
      eventName: "registration",
      visitorId: "returning-visitor",
      sessionId: "signup",
      dedupeKey: "signup-7",
      userId: 7,
      occurredAt: atUtcNoon(cohortDate),
    },
    {
      eventName: "registration",
      visitorId: "returning-visitor",
      sessionId: "signup-retry",
      dedupeKey: "signup-7-retry",
      userId: 7,
      occurredAt: atUtcNoon(cohortDate),
    },
    {
      eventName: "page_view",
      visitorId: "returning-visitor",
      sessionId: "same-day",
      dedupeKey: "same-day-7",
      userId: 7,
      route: "/",
      occurredAt: `${cohortDate}T13:00:00.000Z`,
    },
    {
      eventName: "page_view",
      visitorId: "returning-visitor",
      sessionId: "day-one",
      dedupeKey: "day-one-7",
      userId: 7,
      route: "/",
      occurredAt: atUtcNoon(day1),
    },
    {
      eventName: "game_start",
      visitorId: "returning-visitor",
      sessionId: "day-seven",
      dedupeKey: "day-seven-7",
      userId: 7,
      gameSlug: "word-fusion",
      gameMode: "timed",
      occurredAt: atUtcNoon(day7),
    },
    {
      eventName: "game_completion",
      visitorId: "returning-visitor",
      sessionId: "day-thirty",
      dedupeKey: "day-thirty-7",
      userId: 7,
      gameSlug: "word-fusion",
      gameMode: "timed",
      occurredAt: atUtcNoon(day30),
    },
    {
      eventName: "registration",
      visitorId: "anonymous-return",
      sessionId: "signup-8",
      dedupeKey: "signup-8",
      userId: 8,
      occurredAt: atUtcNoon(cohortDate),
    },
    {
      eventName: "page_view",
      visitorId: "anonymous-return",
      sessionId: "same-day-8",
      dedupeKey: "same-day-8",
      userId: 8,
      route: "/",
      occurredAt: `${cohortDate}T13:00:00.000Z`,
    },
    {
      eventName: "page_view",
      visitorId: "anonymous-return",
      sessionId: "anonymous-day-one",
      dedupeKey: "anonymous-day-one",
      route: "/",
      occurredAt: atUtcNoon(day1),
    },
    {
      eventName: "registration",
      visitorId: "new-signup",
      sessionId: "signup-today",
      dedupeKey: "signup-9",
      userId: 9,
      occurredAt: atUtcNoon(today),
    },
    {
      eventName: "registration",
      visitorId: "yesterday-signup",
      sessionId: "signup-yesterday",
      dedupeKey: "signup-10",
      userId: 10,
      occurredAt: atUtcNoon(yesterday),
    },
    {
      eventName: "page_view",
      visitorId: "yesterday-signup",
      sessionId: "today-activity",
      dedupeKey: "today-activity-10",
      userId: 10,
      route: "/",
      occurredAt: atUtcNoon(today),
    },
  ];

  for (const event of events) await storage.recordAnalyticsEvent(event);
  const report = await storage.getAnalyticsReport(cohortDate, today, { gameSlug: "word-fusion" });

  assert.deepEqual(report.registrationRetention, [
    {
      cohortDate,
      registeredUsers: 2,
      day1: 1,
      day7: 1,
      day30: 1,
    },
    {
      cohortDate: yesterday,
      registeredUsers: 1,
      day1: null,
      day7: null,
      day30: null,
    },
    {
      cohortDate: today,
      registeredUsers: 1,
      day1: null,
      day7: null,
      day30: null,
    },
  ]);
});

test("analytics cleanup removes expired events without removing current activity", async () => {
  const storage = new MemStorage();
  await storage.recordAnalyticsEvent({
    eventName: "page_view",
    visitorId: "expired",
    sessionId: "expired",
    dedupeKey: "expired",
    route: "/",
    occurredAt: "2020-01-01T00:00:00.000Z",
  });
  await storage.recordAnalyticsEvent({
    eventName: "page_view",
    visitorId: "current",
    sessionId: "current",
    dedupeKey: "current",
    route: "/",
    occurredAt: new Date().toISOString(),
  });

  assert.equal(await storage.cleanupAnalyticsEvents(), 1);
  const today = new Date().toISOString().slice(0, 10);
  const report = await storage.getAnalyticsReport(today, today);
  assert.equal(report.totals.uniqueVisitors, 1);
  assert.equal(report.uniqueVisitorsInRetainedHistory, 1);
});

test("analytics reporting route is admin-only", () => {
  const routes: Array<{ method: string; path: string; handlers: unknown[] }> = [];
  const app = {
    post(path: string, ...handlers: unknown[]) {
      routes.push({ method: "post", path, handlers });
    },
    get(path: string, ...handlers: unknown[]) {
      routes.push({ method: "get", path, handlers });
    },
  };
  registerAnalyticsRoutes(app as never);
  const reportRoute = routes.find((route) => route.method === "get" && route.path === "/api/admin/analytics");
  assert.ok(reportRoute);
  assert.equal(reportRoute.handlers[0], requireAdmin);
  const csvRoute = routes.find((route) => route.method === "get" && route.path === "/api/admin/analytics.csv");
  assert.ok(csvRoute);
  assert.equal(csvRoute.handlers[0], requireAdmin);
});

test("analytics retention configuration stays within the documented bounds", () => {
  assert.equal(analyticsRetentionDays({ ANALYTICS_RETENTION_DAYS: "90" } as NodeJS.ProcessEnv), 90);
  assert.equal(analyticsRetentionDays({ ANALYTICS_RETENTION_DAYS: "7" } as NodeJS.ProcessEnv), DEFAULT_ANALYTICS_RETENTION_DAYS);
  assert.equal(analyticsRetentionDays({ ANALYTICS_RETENTION_DAYS: "731" } as NodeJS.ProcessEnv), DEFAULT_ANALYTICS_RETENTION_DAYS);
});

test("analytics accepts every tracked mode offered by the admin toolbar", () => {
  for (const gameMode of ["timed", "untimed", "custom"]) {
    assert.deepEqual(parseAnalyticsFilters({ gameMode }), { gameMode });
  }
  assert.equal(parseAnalyticsFilters({ gameMode: "word-sweep" }), null);
});

test("public analytics ingestion rejects fabricated registrations", async () => {
  const routes: Array<{ method: string; path: string; handlers: Array<(req: any, res: any) => unknown> }> = [];
  const app = {
    post(path: string, ...handlers: Array<(req: any, res: any) => unknown>) {
      routes.push({ method: "post", path, handlers });
    },
    get(path: string, ...handlers: Array<(req: any, res: any) => unknown>) {
      routes.push({ method: "get", path, handlers });
    },
  };
  registerAnalyticsRoutes(app as never);
  const ingestRoute = routes.find((route) => route.method === "post" && route.path === "/api/analytics/events");
  assert.ok(ingestRoute);

  let status = 200;
  let body: unknown;
  await ingestRoute.handlers[0]({
    body: {
      eventName: "registration",
      dedupeKey: "forged-registration",
    },
  }, {
    status(code: number) {
      status = code;
      return this;
    },
    json(value: unknown) {
      body = value;
      return this;
    },
  });

  assert.equal(status, 400);
  assert.deepEqual(body, { error: "Registration events are recorded by the server" });
});