import assert from "node:assert/strict";
import test from "node:test";
import {
  checkWordLengthConstraint,
  getWordLengthConstraintMinimumLength,
  getWordLengthConstraintError,
  getWordLengthConstraintLabel,
  isWordLengthConstraintDraftReady,
} from "./word-length-constraint";

test("word length constraints support exact, minimum, maximum, and inclusive range rules", () => {
  assert.deepEqual(checkWordLengthConstraint("APPLE", { mode: "exact", length: 5 }), { valid: true });
  assert.equal(checkWordLengthConstraint("APP", { mode: "exact", length: 5 }).valid, false);
  assert.deepEqual(checkWordLengthConstraint("APPLE", { mode: "minimum", minLength: 4 }), { valid: true });
  assert.deepEqual(checkWordLengthConstraint("APPLE", { mode: "maximum", maxLength: 5 }), { valid: true });
  assert.deepEqual(checkWordLengthConstraint("APPLE", { mode: "range", minLength: 4, maxLength: 6 }), { valid: true });
  assert.equal(checkWordLengthConstraint("APPLE", { mode: "range", minLength: 6, maxLength: 8 }).valid, false);
});

test("word length constraints reject invalid values and enforce Letter Dodge's four-letter minimum", () => {
  assert.ok(getWordLengthConstraintError({ mode: "exact", length: 0 }));
  assert.ok(getWordLengthConstraintError({ mode: "exact", length: 3 }, 4));
  assert.ok(getWordLengthConstraintError({ mode: "maximum", maxLength: 3 }, 4));
  assert.ok(getWordLengthConstraintError({ mode: "range", minLength: 5, maxLength: 5 }));
  assert.ok(getWordLengthConstraintError({ mode: "exact", length: Number.MAX_SAFE_INTEGER + 1 }));
  assert.equal(getWordLengthConstraintError(undefined), null);
});

test("Letter Position's selected position becomes the minimum allowed word length", () => {
  const minimum = getWordLengthConstraintMinimumLength("letter-position", 5);
  assert.equal(minimum, 5);
  assert.ok(getWordLengthConstraintError({ mode: "exact", length: 4 }, minimum));
  assert.ok(getWordLengthConstraintError({ mode: "minimum", minLength: 4 }, minimum));
  assert.ok(getWordLengthConstraintError({ mode: "maximum", maxLength: 4 }, minimum));
  assert.ok(getWordLengthConstraintError({ mode: "range", minLength: 4, maxLength: 8 }, minimum));
  assert.equal(getWordLengthConstraintError({ mode: "range", minLength: 5, maxLength: 8 }, minimum), null);
  assert.equal(getWordLengthConstraintMinimumLength("letter-position", "5"), 5);
  assert.equal(getWordLengthConstraintMinimumLength("letter-position", undefined), 1);
});

test("incomplete drafts block setup and completed settings have readable labels", () => {
  assert.equal(isWordLengthConstraintDraftReady(undefined), true);
  assert.equal(isWordLengthConstraintDraftReady({ mode: "range", minLength: 4 }), false);
  assert.equal(isWordLengthConstraintDraftReady({ mode: "range", minLength: 4, maxLength: 5 }), true);
  assert.equal(getWordLengthConstraintLabel({ mode: "exact", length: 7 }), "Exactly 7 letters");
  assert.equal(getWordLengthConstraintLabel({ mode: "minimum", minLength: 6 }), "At least 6 letters");
  assert.equal(getWordLengthConstraintLabel({ mode: "maximum", maxLength: 8 }), "Up to 8 letters");
  assert.equal(getWordLengthConstraintLabel({ mode: "range", minLength: 4, maxLength: 9 }), "4–9 letters");
});
