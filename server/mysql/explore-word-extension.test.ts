import assert from "node:assert/strict";
import test from "node:test";
import { drizzle } from "drizzle-orm/mysql-proxy";
import { createMySqlWordExtensionExploreSource } from "./explore-word-extension";
import {
  WordExtensionExploreLetterDataMissingError,
  WordExtensionExploreWordNotFoundError,
} from "../explore/word-extension-explore-types";

const baseLetterRows = [
  { id: 1, word: "CARE", letter: "C", frequency: 1 },
  { id: 1, word: "CARE", letter: "A", frequency: 1 },
  { id: 1, word: "CARE", letter: "R", frequency: 1 },
  { id: 1, word: "CARE", letter: "E", frequency: 1 },
];

test("searches database extensions using letter-frequency counts and exact length", async () => {
  const queries: { sql: string; params: unknown[] }[] = [];
  const db = drizzle(async (sql, params) => {
    queries.push({ sql, params });
    return {
      rows: queries.length === 1
        ? baseLetterRows.map((row) => [row.id, row.word, row.letter, row.frequency])
        : [["CARED"], ["RACED"]],
    };
  });
  const source = createMySqlWordExtensionExploreSource(db);

  const result = await source.search("care", 1, 50);

  assert.equal(queries.length, 2);
  assert.match(queries[0].sql, /`letter_frequency`/);
  assert.match(queries[1].sql, /`letter_frequency`/);
  assert.match(queries[1].sql, /`words`\.`word_length`/);
  assert.match(queries[1].sql, /COUNT\(DISTINCT/i);
  assert.ok(queries[1].params.includes(5));
  assert.equal(result.source, "database");
  assert.deepEqual(result.items, [
    { word: "CARED", lettersAdded: 1 },
    { word: "RACED", lettersAdded: 1 },
  ]);
});

test("supports exact increases above four and returns an empty page when no word matches", async () => {
  const queries: { sql: string; params: unknown[] }[] = [];
  const db = drizzle(async (sql, params) => {
    queries.push({ sql, params });
    return {
      rows: queries.length === 1
        ? baseLetterRows.map((row) => [row.id, row.word, row.letter, row.frequency])
        : [],
    };
  });
  const source = createMySqlWordExtensionExploreSource(db);

  const result = await source.search("CARE", 10, 50);

  assert.match(queries[1].sql, /`words`\.`word_length` = \?/);
  assert.ok(queries[1].params.includes(14));
  assert.deepEqual(result.items, []);
  assert.equal(result.page.hasMore, false);
});

test("blank amount searches any longer matching dictionary word", async () => {
  const queries: { sql: string; params: unknown[] }[] = [];
  const db = drizzle(async (sql, params) => {
    queries.push({ sql, params });
    return {
      rows: queries.length === 1
        ? baseLetterRows.map((row) => [row.id, row.word, row.letter, row.frequency])
        : [],
    };
  });
  const source = createMySqlWordExtensionExploreSource(db);

  const result = await source.search("CARE", null, 50);

  assert.match(queries[1].sql, /`words`\.`word_length` > \?/);
  assert.deepEqual(result.items, []);
});

test("reports a base word missing from the dictionary", async () => {
  const db = drizzle(async () => ({ rows: [] }));
  const source = createMySqlWordExtensionExploreSource(db);

  await assert.rejects(
    () => source.search("UNKNOWN", 1, 50),
    WordExtensionExploreWordNotFoundError,
  );
});

test("fails explicitly when the base word has incomplete letter-frequency rows", async () => {
  const incompleteRows = baseLetterRows.filter((row) => row.letter !== "E");
  const db = drizzle(async () => ({
    rows: incompleteRows.map((row) => [row.id, row.word, row.letter, row.frequency]),
  }));
  const source = createMySqlWordExtensionExploreSource(db);

  await assert.rejects(
    () => source.search("CARE", 1, 50),
    WordExtensionExploreLetterDataMissingError,
  );
});
