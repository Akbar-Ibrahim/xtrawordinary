import assert from "node:assert/strict";
import test from "node:test";
import { parseQuizWordCountInput } from "./quiz-word-count";

test("quiz word targets accept any positive safe integer, including values above 50", () => {
  assert.deepEqual(parseQuizWordCountInput("1"), { valid: true, value: 1 });
  assert.deepEqual(parseQuizWordCountInput("51"), { valid: true, value: 51 });
  assert.deepEqual(parseQuizWordCountInput("250000"), { valid: true, value: 250000 });
});

test("blank quiz word targets remain unset and use the game's finite default", () => {
  assert.deepEqual(parseQuizWordCountInput(""), { valid: true });
  assert.deepEqual(parseQuizWordCountInput("  "), { valid: true });
});

test("quiz word targets reject zero, fractions, infinity, and unsafe integers", () => {
  for (const value of ["0", "-1", "1.5", "Infinity", "9007199254740992"]) {
    assert.deepEqual(parseQuizWordCountInput(value), { valid: false }, value);
  }
});
