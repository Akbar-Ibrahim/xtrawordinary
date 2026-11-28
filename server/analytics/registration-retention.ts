import type {
  AnalyticsEventRecord,
  AnalyticsRegistrationRetentionCohort,
} from "@shared/schema";

function utcDateKey(value: Date | string): string {
  return (value instanceof Date ? value : new Date(value)).toISOString().slice(0, 10);
}

function addUtcDays(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return utcDateKey(date);
}

interface RegistrationRecord {
  cohortDate: string;
  registeredAt: number;
}

export function buildRegistrationRetention(
  events: AnalyticsEventRecord[],
  startDate: string,
  endDate: string,
  today = utcDateKey(new Date()),
): AnalyticsRegistrationRetentionCohort[] {
  const registrations = new Map<number, RegistrationRecord>();

  for (const event of events) {
    if (event.eventName !== "registration" || event.userId == null) continue;
    const registeredAt = new Date(event.occurredAt).getTime();
    if (!Number.isFinite(registeredAt)) continue;

    const existing = registrations.get(event.userId);
    if (!existing || registeredAt < existing.registeredAt) {
      registrations.set(event.userId, {
        cohortDate: utcDateKey(event.occurredAt),
        registeredAt,
      });
    }
  }

  const cohortUsers = new Map<string, Set<number>>();
  for (const [userId, registration] of registrations) {
    if (registration.cohortDate < startDate || registration.cohortDate > endDate) continue;
    const users = cohortUsers.get(registration.cohortDate) ?? new Set<number>();
    users.add(userId);
    cohortUsers.set(registration.cohortDate, users);
  }

  const activityByDate = new Map<string, Set<number>>();
  for (const event of events) {
    if (event.eventName === "registration" || event.userId == null) continue;
    const registration = registrations.get(event.userId);
    if (!registration || new Date(event.occurredAt).getTime() <= registration.registeredAt) continue;

    const date = utcDateKey(event.occurredAt);
    const users = activityByDate.get(date) ?? new Set<number>();
    users.add(event.userId);
    activityByDate.set(date, users);
  }

  return [...cohortUsers.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([cohortDate, users]) => {
      const retained = (days: number): number | null => {
        const targetDate = addUtcDays(cohortDate, days);
        if (targetDate >= today) return null;
        const activeUsers = activityByDate.get(targetDate) ?? new Set<number>();
        return [...users].filter((userId) => activeUsers.has(userId)).length;
      };

      return {
        cohortDate,
        registeredUsers: users.size,
        day1: retained(1),
        day7: retained(7),
        day30: retained(30),
      };
    });
}
