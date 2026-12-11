import {
  WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH,
  WORD_EXTENSION_EXPLORE_MAX_PAGE_SIZE,
  WORD_EXTENSION_EXPLORE_MIN_ADDED_LETTERS,
  WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH,
  type WordExtensionExploreAddedLetters,
  type WordExtensionExplorePage,
} from "@shared/word-extension-explore";
import { decodeExploreCursor, encodeExploreCursor } from "./pagination";

const CURSOR_SCOPE = "word-extension-explore-results";

export function normalizeWordExtensionBaseWord(word: string): string {
  return word.trim().toUpperCase();
}

export function countWordExtensionLetters(word: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const letter of word) {
    counts.set(letter, (counts.get(letter) ?? 0) + 1);
  }
  return counts;
}

export function validateWordExtensionBaseWord(word: string): void {
  if (
    word.length < WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH
    || word.length > WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH
    || !/^[A-Z]+$/.test(word)
  ) {
    throw new RangeError(
      `Enter a dictionary word using ${WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH}–${WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH} letters A–Z.`,
    );
  }
}

export function validateWordExtensionAddedLetters(
  baseWord: string,
  lettersToAdd: WordExtensionExploreAddedLetters | null,
): void {
  if (lettersToAdd === null) return;

  if (
    !Number.isSafeInteger(lettersToAdd)
    || lettersToAdd < WORD_EXTENSION_EXPLORE_MIN_ADDED_LETTERS
    || !Number.isSafeInteger(baseWord.length + lettersToAdd)
  ) {
    throw new RangeError("Enter a positive whole number of added letters.");
  }
}

function cursorContext(
  baseWord: string,
  lettersToAdd: WordExtensionExploreAddedLetters | null,
): string {
  return JSON.stringify({ baseWord, lettersToAdd });
}

function hasRequiredLetterCounts(
  word: string,
  requiredLetters: ReadonlyMap<string, number>,
): boolean {
  const actualLetters = countWordExtensionLetters(word);
  return [...requiredLetters].every(
    ([letter, count]) => (actualLetters.get(letter) ?? 0) >= count,
  );
}

export function createWordExtensionExplorePage(
  baseWordInput: string,
  lettersToAdd: WordExtensionExploreAddedLetters | null,
  candidateWords: readonly string[],
  limit: number,
  cursor: string | undefined,
  source: WordExtensionExplorePage["source"],
): WordExtensionExplorePage {
  const baseWord = normalizeWordExtensionBaseWord(baseWordInput);
  validateWordExtensionBaseWord(baseWord);
  validateWordExtensionAddedLetters(baseWord, lettersToAdd);

  const context = cursorContext(baseWord, lettersToAdd);
  const after = decodeExploreCursor(cursor, CURSOR_SCOPE, context);
  const requiredLetters = countWordExtensionLetters(baseWord);
  const matchingWords = [...new Set(candidateWords.map(normalizeWordExtensionBaseWord))]
    .filter((word) => /^[A-Z]+$/.test(word))
    .map((word) => ({
      word,
      lettersAdded: word.length - baseWord.length,
    }))
    .filter(({ word, lettersAdded }) =>
      lettersAdded >= 1
      && (lettersToAdd === null || lettersAdded === lettersToAdd)
      && hasRequiredLetterCounts(word, requiredLetters),
    )
    .sort((left, right) => left.word.localeCompare(right.word, "en"))
    .filter(({ word }) => !after || word > after);

  const cappedLimit = Math.max(1, Math.min(Math.floor(limit), WORD_EXTENSION_EXPLORE_MAX_PAGE_SIZE));
  const pageWords = matchingWords.slice(0, cappedLimit + 1);
  const hasMore = pageWords.length > cappedLimit;
  const items = (hasMore ? pageWords.slice(0, cappedLimit) : pageWords)
    .map(({ word, lettersAdded }) => ({ word, lettersAdded }));
  const lastWord = items.at(-1)?.word;

  return {
    baseWord,
    lettersToAdd,
    items,
    page: {
      limit: cappedLimit,
      hasMore,
      nextCursor: hasMore && lastWord
        ? encodeExploreCursor(CURSOR_SCOPE, context, lastWord)
        : null,
    },
    source,
  };
}
