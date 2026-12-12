/**
 * Time limits are stored and passed to game components in seconds.
 * Custom time entry uses whole minutes, converted through this helper.
 */
export function isValidTimeLimitSeconds(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function minutesToTimeLimitSeconds(minutes: unknown): number | undefined {
  if (typeof minutes !== "number" || !Number.isSafeInteger(minutes) || minutes < 1) {
    return undefined;
  }

  const seconds = minutes * 60;
  return isValidTimeLimitSeconds(seconds) ? seconds : undefined;
}
