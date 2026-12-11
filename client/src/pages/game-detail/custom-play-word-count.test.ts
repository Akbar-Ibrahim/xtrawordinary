import assert from "node:assert/strict";
import { parseCustomPlayWordCount } from "./custom-play-word-count";

assert.deepEqual(parseCustomPlayWordCount(""), { value: undefined, isValid: true });
assert.deepEqual(parseCustomPlayWordCount("1"), { value: 1, isValid: true });
assert.deepEqual(parseCustomPlayWordCount("250"), { value: 250, isValid: true });
assert.deepEqual(parseCustomPlayWordCount("0"), { value: undefined, isValid: false });
assert.deepEqual(parseCustomPlayWordCount("-3"), { value: undefined, isValid: false });
assert.deepEqual(parseCustomPlayWordCount("2.5"), { value: undefined, isValid: false });
assert.deepEqual(parseCustomPlayWordCount("1e100"), { value: undefined, isValid: false });
assert.deepEqual(parseCustomPlayWordCount("not a number"), { value: undefined, isValid: false });
