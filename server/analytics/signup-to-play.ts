import type {
  AnalyticsEventRecord,
  AnalyticsSignupToPlayCohort,
  AnalyticsSignupToPlayGame,
  AnalyticsSignupToPlayGameCohort,
} from "@shared/schema";

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVATION_WINDOWS = [1, 7, 14, 30] as const;

interface Registration {
  cohortDate: string;
  registeredAt: number;
  sessionId: string;
}

interface FirstGameEvent {
  occurredAt: number;
  sessionId: string;
}

interface CohortAccumulator {
  users: Map<number, Registration>;
  starts: Map<number, FirstGameEvent>;
  completions: Map<number, FirstGameEvent>;
}

interface SignupToPlayMetrics {
  registeredUsers: number;
  firstGameStartSameSession: number;
  firstGameStartLaterSessionWithin1Day: number | null;
  firstGameStartLaterSessionWithin7Days: number | null;
  firstGameStartLaterSessionWithin14Days: number | null;
  firstGameStartLaterSessionWithin30Days: number | null;
  firstGameCompletionSameSession: number;
  firstGameCompletionLaterSessionWithin1Day: number | null;
  firstGameCompletionLaterSessionWithin7Days: number | null;
  firstGameCompletionLaterSessionWithin14Days: number | null;
  firstGameCompletionLaterSessionWithin30Days: number | null;
  medianMinutesToFirstGameStart: number | null;
  medianMinutesToFirstGameCompletion: number | null;
}

function utcDateKey(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString().slice(0, 10);
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const result = sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
  return Math.round(result / 60_000);
}

function firstGameEventsByUser(
  events: AnalyticsEventRecord[],
  registrations: Map<number, Registration>,
  eventName: "game_start" | "game_completion",
): Map<number, FirstGameEvent> {
  const firstEvents = new Map<number, FirstGameEvent>();
  for (const event of events) {
    if (event.eventName !== eventName || event.userId == null) continue;
    const registration = registrations.get(event.userId);
    if (!registration) continue;
    const occurredAt = new Date(event.occurredAt).getTime();
    if (!Number.isFinite(occurredAt) || occurredAt <= registration.registeredAt) continue;
    const existing = firstEvents.get(event.userId);
    if (!existing || occurredAt < existing.occurredAt) {
      firstEvents.set(event.userId, { occurredAt, sessionId: event.sessionId });
    }
  }
  return firstEvents;
}

function firstGameEventsByGameAndMode(
  events: AnalyticsEventRecord[],
  registrations: Map<number, Registration>,
  eventName: "game_start" | "game_completion",
): Map<string, Map<number, FirstGameEvent>> {
  const eventsByGameMode = new Map<string, Map<number, FirstGameEvent>>();
  for (const event of events) {
    if (event.eventName !== eventName || event.userId == null || !event.gameSlug) continue;
    const registration = registrations.get(event.userId);
    if (!registration) continue;
    const occurredAt = new Date(event.occurredAt).getTime();
    if (!Number.isFinite(occurredAt) || occurredAt <= registration.registeredAt) continue;

    const gameMode = event.gameMode ?? "unknown";
    const gameModeKey = `${event.gameSlug}\u0000${gameMode}`;
    const firstEvents = eventsByGameMode.get(gameModeKey) ?? new Map<number, FirstGameEvent>();
    const existing = firstEvents.get(event.userId);
    if (!existing || occurredAt < existing.occurredAt) {
      firstEvents.set(event.userId, { occurredAt, sessionId: event.sessionId });
    }
    eventsByGameMode.set(gameModeKey, firstEvents);
  }
  return eventsByGameMode;
}

function summarizeSignupToPlay(
  users: Map<number, Registration>,
  starts: Map<number, FirstGameEvent>,
  completions: Map<number, FirstGameEvent>,
  now: number,
): SignupToPlayMetrics {
  let latestRegistration = 0;
  for (const registration of users.values()) {
    latestRegistration = Math.max(latestRegistration, registration.registeredAt);
  }

  const countWithin = (
    firstEvents: Map<number, FirstGameEvent>,
    windowDays: number,
  ): number | null => {
    if (latestRegistration + windowDays * DAY_MS > now) return null;
    let count = 0;
    for (const [userId, event] of firstEvents) {
      const registration = users.get(userId);
      if (registration
        && event.sessionId !== registration.sessionId
        && event.occurredAt - registration.registeredAt <= windowDays * DAY_MS) {
        count++;
      }
    }
    return count;
  };
  const sameSession = (firstEvents: Map<number, FirstGameEvent>): number =>
    [...firstEvents.entries()].filter(([userId, event]) =>
      users.get(userId)?.sessionId === event.sessionId,
    ).length;
  const medianWithin30Days = (firstEvents: Map<number, FirstGameEvent>): number | null => {
    if (latestRegistration + 30 * DAY_MS > now) return null;
    const durations: number[] = [];
    for (const [userId, event] of firstEvents) {
      const registration = users.get(userId);
      if (!registration) continue;
      const duration = event.occurredAt - registration.registeredAt;
      if (duration <= 30 * DAY_MS) durations.push(duration);
    }
    return median(durations);
  };

  return {
    registeredUsers: users.size,
    firstGameStartSameSession: sameSession(starts),
    firstGameStartLaterSessionWithin1Day: countWithin(starts, ACTIVATION_WINDOWS[0]),
    firstGameStartLaterSessionWithin7Days: countWithin(starts, ACTIVATION_WINDOWS[1]),
    firstGameStartLaterSessionWithin14Days: countWithin(starts, ACTIVATION_WINDOWS[2]),
    firstGameStartLaterSessionWithin30Days: countWithin(starts, ACTIVATION_WINDOWS[3]),
    firstGameCompletionSameSession: sameSession(completions),
    firstGameCompletionLaterSessionWithin1Day: countWithin(completions, ACTIVATION_WINDOWS[0]),
    firstGameCompletionLaterSessionWithin7Days: countWithin(completions, ACTIVATION_WINDOWS[1]),
    firstGameCompletionLaterSessionWithin14Days: countWithin(completions, ACTIVATION_WINDOWS[2]),
    firstGameCompletionLaterSessionWithin30Days: countWithin(completions, ACTIVATION_WINDOWS[3]),
    medianMinutesToFirstGameStart: medianWithin30Days(starts),
    medianMinutesToFirstGameCompletion: medianWithin30Days(completions),
  };
}

export function buildSignupToPlayCohorts(
  events: AnalyticsEventRecord[],
  startDate: string,
  endDate: string,
  now = Date.now(),
): AnalyticsSignupToPlayCohort[] {
  const registrations = new Map<number, Registration>();
  for (const event of events) {
    if (event.eventName !== "registration" || event.userId == null) continue;
    const registeredAt = new Date(event.occurredAt).getTime();
    if (!Number.isFinite(registeredAt)) continue;
    const existing = registrations.get(event.userId);
    if (!existing || registeredAt < existing.registeredAt) {
      registrations.set(event.userId, {
        cohortDate: utcDateKey(event.occurredAt),
        registeredAt,
        sessionId: event.sessionId,
      });
    }
  }

  const cohorts = new Map<string, CohortAccumulator>();
  for (const [userId, registration] of registrations) {
    if (registration.cohortDate < startDate || registration.cohortDate > endDate) continue;
    const cohort = cohorts.get(registration.cohortDate) ?? {
      users: new Map<number, Registration>(),
      starts: new Map<number, FirstGameEvent>(),
      completions: new Map<number, FirstGameEvent>(),
    };
    cohort.users.set(userId, registration);
    cohorts.set(registration.cohortDate, cohort);
  }

  const starts = firstGameEventsByUser(events, registrations, "game_start");
  const completions = firstGameEventsByUser(events, registrations, "game_completion");
  for (const cohort of cohorts.values()) {
    for (const userId of cohort.users.keys()) {
      const start = starts.get(userId);
      const completion = completions.get(userId);
      if (start) cohort.starts.set(userId, start);
      if (completion) cohort.completions.set(userId, completion);
    }
  }

  return [...cohorts.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([cohortDate, cohort]) => ({
      cohortDate,
      ...summarizeSignupToPlay(cohort.users, cohort.starts, cohort.completions, now),
    }));
}

export function buildSignupToPlayByGameAndMode(
  events: AnalyticsEventRecord[],
  startDate: string,
  endDate: string,
  now = Date.now(),
): AnalyticsSignupToPlayGame[] {
  const registrations = new Map<number, Registration>();
  for (const event of events) {
    if (event.eventName !== "registration" || event.userId == null) continue;
    const registeredAt = new Date(event.occurredAt).getTime();
    if (!Number.isFinite(registeredAt)) continue;
    const existing = registrations.get(event.userId);
    if (!existing || registeredAt < existing.registeredAt) {
      registrations.set(event.userId, {
        cohortDate: utcDateKey(event.occurredAt),
        registeredAt,
        sessionId: event.sessionId,
      });
    }
  }
  const users = new Map([...registrations].filter(([, registration]) =>
    registration.cohortDate >= startDate && registration.cohortDate <= endDate,
  ));
  const starts = firstGameEventsByGameAndMode(events, users, "game_start");
  const completions = firstGameEventsByGameAndMode(events, users, "game_completion");
  const gameModeKeys = new Set([...starts.keys(), ...completions.keys()]);

  return [...gameModeKeys]
    .sort((first, second) => first.localeCompare(second))
    .map((gameModeKey) => {
      const separatorIndex = gameModeKey.indexOf("\u0000");
      const gameSlug = gameModeKey.slice(0, separatorIndex);
      const gameMode = gameModeKey.slice(separatorIndex + 1);
      return {
        gameSlug,
        gameMode,
        ...summarizeSignupToPlay(
          users,
          starts.get(gameModeKey) ?? new Map<number, FirstGameEvent>(),
          completions.get(gameModeKey) ?? new Map<number, FirstGameEvent>(),
          now,
        ),
      };
    });
}

export function buildSignupToPlayByGameModeAndCohort(
  events: AnalyticsEventRecord[],
  startDate: string,
  endDate: string,
  now = Date.now(),
): AnalyticsSignupToPlayGameCohort[] {
  const registrations = new Map<number, Registration>();
  for (const event of events) {
    if (event.eventName !== "registration" || event.userId == null) continue;
    const registeredAt = new Date(event.occurredAt).getTime();
    if (!Number.isFinite(registeredAt)) continue;
    const existing = registrations.get(event.userId);
    if (!existing || registeredAt < existing.registeredAt) {
      registrations.set(event.userId, {
        cohortDate: utcDateKey(event.occurredAt),
        registeredAt,
        sessionId: event.sessionId,
      });
    }
  }

  const usersByCohort = new Map<string, Map<number, Registration>>();
  const users = new Map<number, Registration>();
  for (const [userId, registration] of registrations) {
    if (registration.cohortDate < startDate || registration.cohortDate > endDate) continue;
    users.set(userId, registration);
    const cohortUsers = usersByCohort.get(registration.cohortDate) ?? new Map<number, Registration>();
    cohortUsers.set(userId, registration);
    usersByCohort.set(registration.cohortDate, cohortUsers);
  }

  const starts = new Map<string, Map<number, FirstGameEvent>>();
  const completions = new Map<string, Map<number, FirstGameEvent>>();
  const addEvents = (eventName: "game_start" | "game_completion") => {
    for (const event of events) {
      if (event.eventName !== eventName || event.userId == null || !event.gameSlug) continue;
      const registration = users.get(event.userId);
      if (!registration) continue;
      const occurredAt = new Date(event.occurredAt).getTime();
      if (!Number.isFinite(occurredAt) || occurredAt <= registration.registeredAt) continue;

      const gameMode = event.gameMode ?? "unknown";
      const key = `${registration.cohortDate}\u0000${event.gameSlug}\u0000${gameMode}`;
      const eventsByUser = (eventName === "game_start" ? starts : completions);
      const firstEvents = eventsByUser.get(key) ?? new Map<number, FirstGameEvent>();
      const existing = firstEvents.get(event.userId);
      if (!existing || occurredAt < existing.occurredAt) {
        firstEvents.set(event.userId, { occurredAt, sessionId: event.sessionId });
      }
      eventsByUser.set(key, firstEvents);
    }
  };
  addEvents("game_start");
  addEvents("game_completion");

  const cohortGameModeKeys = new Set([...starts.keys(), ...completions.keys()]);
  return [...cohortGameModeKeys]
    .sort((first, second) => first.localeCompare(second))
    .map((key) => {
      const cohortSeparator = key.indexOf("\u0000");
      const gameModeSeparator = key.indexOf("\u0000", cohortSeparator + 1);
      const cohortDate = key.slice(0, cohortSeparator);
      const gameSlug = key.slice(cohortSeparator + 1, gameModeSeparator);
      const gameMode = key.slice(gameModeSeparator + 1);
      return {
        cohortDate,
        gameSlug,
        gameMode,
        ...summarizeSignupToPlay(
          usersByCohort.get(cohortDate) ?? new Map<number, Registration>(),
          starts.get(key) ?? new Map<number, FirstGameEvent>(),
          completions.get(key) ?? new Map<number, FirstGameEvent>(),
          now,
        ),
      };
    });
}
