export type WordLengthConstraintMode = "exact" | "minimum" | "maximum" | "range";

export type WordLengthConstraint =
  | { mode: "exact"; length: number }
  | { mode: "minimum"; minLength: number }
  | { mode: "maximum"; maxLength: number }
  | { mode: "range"; minLength: number; maxLength: number };

export type WordLengthConstraintDraft = {
  mode: WordLengthConstraintMode;
  length?: number;
  minLength?: number;
  maxLength?: number;
};

export type WordLengthConstraintGameSlug =
  | "letter-hunt"
  | "letter-dodge"
  | "letter-frequency"
  | "letter-position";

export function isWordLengthConstraintGameSlug(value: string): value is WordLengthConstraintGameSlug {
  return ["letter-hunt", "letter-dodge", "letter-frequency", "letter-position"].includes(value);
}

export function getWordLengthConstraintMinimumLength(
  gameSlug: WordLengthConstraintGameSlug,
  position?: unknown,
): number {
  if (gameSlug === "letter-dodge") return 4;
  if (gameSlug === "letter-position") {
    const numericPosition =
      typeof position === "number"
        ? position
        : typeof position === "string" && position.trim() !== ""
          ? Number(position)
          : NaN;
    return Number.isSafeInteger(numericPosition) && numericPosition >= 1 && numericPosition <= 8
      ? numericPosition
      : 1;
  }
  return 1;
}

export function getWordLengthConstraintError(
  value: unknown,
  minimumAllowedLength = 1,
): string | null {
  if (value === undefined || value === null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return "Choose a valid word length constraint";
  }

  const constraint = value as Record<string, unknown>;
  const isValidLength = (length: unknown) =>
    Number.isSafeInteger(length) && Number(length) >= minimumAllowedLength;

  switch (constraint.mode) {
    case "exact":
      return isValidLength(constraint.length) ? null : `Choose a whole-number length of at least ${minimumAllowedLength}`;
    case "minimum":
      return isValidLength(constraint.minLength) ? null : `Choose a whole-number minimum of at least ${minimumAllowedLength}`;
    case "maximum":
      return isValidLength(constraint.maxLength) ? null : `Choose a whole-number maximum of at least ${minimumAllowedLength}`;
    case "range":
      if (!isValidLength(constraint.minLength) || !isValidLength(constraint.maxLength)) {
        return `Choose whole-number lengths of at least ${minimumAllowedLength}`;
      }
      return Number(constraint.maxLength) > Number(constraint.minLength)
        ? null
        : "Maximum length must be greater than minimum length";
    default:
      return "Choose a valid word length constraint";
  }
}

export function isWordLengthConstraintDraftReady(
  value: unknown,
  minimumAllowedLength = 1,
): boolean {
  return getWordLengthConstraintError(value, minimumAllowedLength) === null;
}

export function checkWordLengthConstraint(
  word: string,
  value: unknown,
  minimumAllowedLength = 1,
): { valid: boolean; message?: string } {
  if (value === undefined || value === null) return { valid: true };

  const configError = getWordLengthConstraintError(value, minimumAllowedLength);
  if (configError) return { valid: false, message: configError };

  const constraint = value as WordLengthConstraint;
  const length = word.trim().length;

  switch (constraint.mode) {
    case "exact":
      return length === constraint.length
        ? { valid: true }
        : { valid: false, message: `Word must be exactly ${constraint.length} letters` };
    case "minimum":
      return length >= constraint.minLength
        ? { valid: true }
        : { valid: false, message: `Word must be at least ${constraint.minLength} letters` };
    case "maximum":
      return length <= constraint.maxLength
        ? { valid: true }
        : { valid: false, message: `Word must be no more than ${constraint.maxLength} letters` };
    case "range":
      return length >= constraint.minLength && length <= constraint.maxLength
        ? { valid: true }
        : { valid: false, message: `Word must be ${constraint.minLength}–${constraint.maxLength} letters` };
  }
}

export function getWordLengthConstraintLabel(value: unknown): string | undefined {
  if (value === undefined || value === null || getWordLengthConstraintError(value)) return undefined;

  const constraint = value as WordLengthConstraint;
  switch (constraint.mode) {
    case "exact":
      return `Exactly ${constraint.length} letters`;
    case "minimum":
      return `At least ${constraint.minLength} letters`;
    case "maximum":
      return `Up to ${constraint.maxLength} letters`;
    case "range":
      return `${constraint.minLength}–${constraint.maxLength} letters`;
  }
}
