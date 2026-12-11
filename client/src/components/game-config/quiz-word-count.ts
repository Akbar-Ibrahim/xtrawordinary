export type ParsedQuizWordCount =
  | { valid: true; value?: number }
  | { valid: false };

export function parseQuizWordCountInput(value: string): ParsedQuizWordCount {
  if (value.trim() === "") return { valid: true };

  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 1) return { valid: false };

  return { valid: true, value: count };
}
