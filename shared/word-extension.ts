export const WORD_EXTENSION_VARIANTS = [
  {
    lettersToAdd: 1,
    difficulty: "Easy",
    label: "Easy (+1)",
    slug: "word-extension-1",
  },
  {
    lettersToAdd: 2,
    difficulty: "Medium",
    label: "Medium (+2)",
    slug: "word-extension-2",
  },
  {
    lettersToAdd: 3,
    difficulty: "Hard",
    label: "Hard (+3)",
    slug: "word-extension-3",
  },
  {
    lettersToAdd: 4,
    difficulty: "Expert",
    label: "Expert (+4)",
    slug: "word-extension-4",
  },
] as const;

export type WordExtensionLettersToAdd =
  (typeof WORD_EXTENSION_VARIANTS)[number]["lettersToAdd"];

export const WORD_EXTENSION_GAME_MODES = WORD_EXTENSION_VARIANTS.map(
  ({ label, slug }) => ({ label, slug }),
);

export function getWordExtensionLeaderboardSlug(
  lettersToAdd: WordExtensionLettersToAdd,
): string {
  const variant = WORD_EXTENSION_VARIANTS.find(
    (candidate) => candidate.lettersToAdd === lettersToAdd,
  );
  if (!variant) {
    throw new RangeError(
      `Unsupported Word Extension difficulty: +${lettersToAdd} letters`,
    );
  }
  return variant.slug;
}

export function isValidWordExtensionCandidate(
  shownWord: string,
  submittedWord: string,
  lettersToAdd: number,
): boolean {
  if (!Number.isInteger(lettersToAdd) || lettersToAdd < 1) return false;

  const shown = shownWord.trim().toUpperCase();
  const submitted = submittedWord.trim().toUpperCase();
  if (!/^[A-Z]+$/.test(shown) || !/^[A-Z]+$/.test(submitted)) return false;
  if (submitted.length !== shown.length + lettersToAdd) return false;

  const submittedCounts = new Map<string, number>();
  for (const ch of submitted) {
    submittedCounts.set(ch, (submittedCounts.get(ch) ?? 0) + 1);
  }
  for (const ch of shown) {
    const remaining = submittedCounts.get(ch) ?? 0;
    if (remaining <= 0) return false;
    submittedCounts.set(ch, remaining - 1);
  }

  return true;
}
