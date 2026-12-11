export function parseCustomPlayWordCount(rawValue: string): {
  value: number | undefined;
  isValid: boolean;
} {
  if (rawValue === "") {
    return { value: undefined, isValid: true };
  }

  const value = Number(rawValue);
  if (!Number.isSafeInteger(value) || value < 1) {
    return { value: undefined, isValid: false };
  }

  return { value, isValid: true };
}
