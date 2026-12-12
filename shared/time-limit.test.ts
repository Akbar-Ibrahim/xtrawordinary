import assert from "node:assert/strict";
import test from "node:test";
import { isValidTimeLimitSeconds, minutesToTimeLimitSeconds } from "./time-limit";

test("custom whole minutes convert to seconds without a product-defined duration cap", () => {
  assert.equal(minutesToTimeLimitSeconds(1), 60);
  assert.equal(minutesToTimeLimitSeconds(5), 300);
  assert.equal(minutesToTimeLimitSeconds(100), 6000);
});

test("custom time rejects non-positive, fractional, and unsafe values", () => {
  for (const minutes of [0, -1, 1.5, Number.MAX_SAFE_INTEGER]) {
    assert.equal(minutesToTimeLimitSeconds(minutes), undefined, String(minutes));
  }
  assert.equal(minutesToTimeLimitSeconds("10"), undefined);
});

test("time limits must be positive safe whole seconds", () => {
  assert.equal(isValidTimeLimitSeconds(6000), true);
  assert.equal(isValidTimeLimitSeconds(0), false);
  assert.equal(isValidTimeLimitSeconds(1.5), false);
  assert.equal(isValidTimeLimitSeconds(Number.MAX_SAFE_INTEGER + 1), false);
});
