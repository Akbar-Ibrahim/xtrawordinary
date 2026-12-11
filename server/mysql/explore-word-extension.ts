import { and, eq, gte, gt, or, sql } from "drizzle-orm";
import {
  WORD_EXTENSION_EXPLORE_MAX_PAGE_SIZE,
  type WordExtensionExploreAddedLetters,
} from "@shared/word-extension-explore";
import * as schema from "../db-schema";
import type { WordExtensionExploreSource } from "../explore/word-extension-explore-types";
import {
  WordExtensionExploreLetterDataMissingError,
  WordExtensionExploreWordNotFoundError,
} from "../explore/word-extension-explore-types";
import {
  countWordExtensionLetters,
  createWordExtensionExplorePage,
  normalizeWordExtensionBaseWord,
  validateWordExtensionAddedLetters,
  validateWordExtensionBaseWord,
} from "../explore/word-extension-explore-utils";
import { decodeExploreCursor } from "../explore/pagination";

const DATABASE_SOURCE = "database" as const;
const CURSOR_SCOPE = "word-extension-explore-results";
type DbHandle = any;

interface BaseLetterRow {
  id: number;
  word: string;
  letter: string | null;
  frequency: number | null;
}

function isAlphabeticWord(column: unknown) {
  return sql`LOWER(${column}) REGEXP '^[a-z]+$'`;
}

function validateBaseLetterRows(word: string, rows: BaseLetterRow[]): Map<string, number> {
  if (rows.length === 0) throw new WordExtensionExploreWordNotFoundError(word);

  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.letter && row.frequency !== null) {
      counts.set(row.letter.toUpperCase(), Number(row.frequency));
    }
  }

  const expected = countWordExtensionLetters(word);
  if (
    counts.size !== expected.size
    || [...expected].some(([letter, count]) => counts.get(letter) !== count)
  ) {
    throw new WordExtensionExploreLetterDataMissingError(word);
  }
  return counts;
}

async function loadBaseLetterCounts(db: DbHandle, baseWord: string): Promise<Map<string, number>> {
  const rows = await db
    .select({
      id: schema.words.id,
      word: schema.words.word,
      letter: schema.letterFrequency.letter,
      frequency: schema.letterFrequency.frequency,
    })
    .from(schema.words)
    .leftJoin(schema.letterFrequency, eq(schema.letterFrequency.wordId, schema.words.id))
    .where(and(
      eq(sql`UPPER(${schema.words.word})`, baseWord),
      isAlphabeticWord(schema.words.word),
    ));
  return validateBaseLetterRows(baseWord, rows);
}

function cursorContext(baseWord: string, lettersToAdd: WordExtensionExploreAddedLetters | null): string {
  return JSON.stringify({ baseWord, lettersToAdd });
}

async function findExtensions(
  db: DbHandle,
  baseWordLength: number,
  letterCounts: ReadonlyMap<string, number>,
  lettersToAdd: WordExtensionExploreAddedLetters | null,
  after: string | undefined,
  limit: number,
): Promise<Array<{ word: string }>> {
  const lengthCondition = lettersToAdd === null
    ? gt(schema.words.wordLength, baseWordLength)
    : eq(schema.words.wordLength, baseWordLength + lettersToAdd);
  const requiredLetterConditions = or(...[...letterCounts].map(([letter, count]) =>
    and(
      eq(schema.letterFrequency.letter, letter),
      gte(schema.letterFrequency.frequency, count),
    ),
  ));

  return db
    .select({ word: schema.words.word })
    .from(schema.words)
    .innerJoin(schema.letterFrequency, eq(schema.letterFrequency.wordId, schema.words.id))
    .where(and(
      lengthCondition,
      requiredLetterConditions,
      isAlphabeticWord(schema.words.word),
      after ? gt(sql`UPPER(${schema.words.word})`, after) : undefined,
    ))
    .groupBy(schema.words.id, schema.words.word)
    .having(sql`COUNT(DISTINCT ${schema.letterFrequency.letter}) = ${letterCounts.size}`)
    .orderBy(sql`UPPER(${schema.words.word})`)
    .limit(limit + 1);
}

export function createMySqlWordExtensionExploreSource(db: DbHandle): WordExtensionExploreSource {
  return {
    async search(baseWordInput, lettersToAdd, limit, cursor) {
      const baseWord = normalizeWordExtensionBaseWord(baseWordInput);
      validateWordExtensionBaseWord(baseWord);
      validateWordExtensionAddedLetters(baseWord, lettersToAdd);
      const letterCounts = await loadBaseLetterCounts(db, baseWord);
      const context = cursorContext(baseWord, lettersToAdd);
      const after = decodeExploreCursor(cursor, CURSOR_SCOPE, context);
      const cappedLimit = Math.max(1, Math.min(Math.floor(limit), WORD_EXTENSION_EXPLORE_MAX_PAGE_SIZE));
      const rows = await findExtensions(
        db,
        baseWord.length,
        letterCounts,
        lettersToAdd,
        after,
        cappedLimit,
      );

      return createWordExtensionExplorePage(
        baseWord,
        lettersToAdd,
        rows.map((row: { word: string }) => row.word),
        cappedLimit,
        cursor,
        DATABASE_SOURCE,
      );
    },
  };
}
