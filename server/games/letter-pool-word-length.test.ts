import assert from "node:assert/strict";
import test from "node:test";
import { LETTER_POOL_MAX_WORD_LENGTH, LETTER_POOL_MIN_WORD_LENGTH } from "@shared/letter-pool";
import { MemStorage } from "../mem-storage";

test("in-memory Letter Pool targets stay within the supported word length range", async () => {
  const words = await new MemStorage().getLetterPoolWords();

  assert.ok(words.length > 0);
  assert.ok(words.every(({ word }) =>
    word.length >= LETTER_POOL_MIN_WORD_LENGTH &&
    word.length <= LETTER_POOL_MAX_WORD_LENGTH,
  ));
});
