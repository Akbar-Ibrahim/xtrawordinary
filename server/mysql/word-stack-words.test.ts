import assert from "node:assert/strict";
import test from "node:test";
import { drizzle } from "drizzle-orm/mysql-proxy";
import { WORD_STACK_MAX_WORD_LENGTH } from "@shared/word-stack";
import { getWordStackPuzzles } from "./words";

test("Word Stack puzzle queries and fallback data cap targets at eight letters", async () => {
  const queries: { sql: string; params: unknown[] }[] = [];
  const db = drizzle(async (sql, params) => {
    queries.push({ sql, params });
    return { rows: [] };
  });

  const puzzles = await getWordStackPuzzles(db, {
    getWordStackPuzzles: () => [
      { targetWord: "EIGHTLET", startWord: "AT" },
      { targetWord: "TOOLONGER", startWord: "AT" },
    ],
  });

  assert.equal(queries.length, 1);
  assert.match(queries[0].sql, /`words`\.`word_length`/);
  assert.ok(queries[0].params.includes(WORD_STACK_MAX_WORD_LENGTH));
  assert.deepEqual(puzzles, [{ targetWord: "EIGHTLET", startWord: "AT" }]);
});
