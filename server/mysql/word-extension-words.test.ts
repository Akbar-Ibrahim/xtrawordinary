import assert from "node:assert/strict";
import test from "node:test";
import { drizzle } from "drizzle-orm/mysql-proxy";
import { MemStorage } from "../mem-storage";
import { validateWordExtension } from "./words";

test("MySQL Word Extension validation checks dictionary membership in words without requiring word_derivatives", async () => {
  const queries: { sql: string; params: unknown[] }[] = [];
  const db = drizzle(async (sql, params) => {
    queries.push({ sql, params });
    return { rows: [[42]] };
  });

  const result = await validateWordExtension(
    db,
    { validateWordExtension: async () => ({ valid: false }) },
    "RANGE",
    "DANGER",
    1,
  );

  assert.deepEqual(result, { valid: true });
  assert.equal(queries.length, 1);
  assert.match(queries[0].sql, /from `words`/i);
  assert.doesNotMatch(queries[0].sql, /word_derivatives/i);
  assert.ok(queries[0].params.includes("DANGER"));
});

test("MySQL Word Extension validation rejects letter-multiset mismatches before querying the database", async () => {
  const queries: { sql: string; params: unknown[] }[] = [];
  const db = drizzle(async (sql, params) => {
    queries.push({ sql, params });
    return { rows: [[1]] };
  });

  const result = await validateWordExtension(
    db,
    { validateWordExtension: async () => ({ valid: true }) },
    "RANGE",
    "PLANET",
    1,
  );

  assert.deepEqual(result, { valid: false });
  assert.equal(queries.length, 0);
});

test("MemStorage Word Extension accepts dictionary words outside the hardcoded fallback list", async () => {
  const storage = new MemStorage();

  const charge = await storage.validateWordExtension("REACH", "CHARGE", 1);
  const breath = await storage.validateWordExtension("HEART", "BREATH", 1);
  const orange = await storage.validateWordExtension("RANGE", "ORANGE", 1);
  const invalidLetters = await storage.validateWordExtension("RANGE", "PLANET", 1);
  const wrongLength = await storage.validateWordExtension("RANGE", "ORANGES", 1);

  assert.deepEqual(charge, { valid: true });
  assert.deepEqual(breath, { valid: true });
  assert.deepEqual(orange, { valid: true });
  assert.deepEqual(invalidLetters, { valid: false });
  assert.deepEqual(wrongLength, { valid: false });
});
