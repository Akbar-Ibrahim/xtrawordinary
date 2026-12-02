import assert from "node:assert/strict";
import test from "node:test";
import {
  DOUBLE_SWAP_EXAMPLE_CHAIN,
  getDoubleSwapReplacement,
} from "./double-swap-example";

test("the homepage Double Swap ladder replaces exactly two letters per step", () => {
  const transitions = DOUBLE_SWAP_EXAMPLE_CHAIN.slice(1).map((word, index) =>
    getDoubleSwapReplacement(DOUBLE_SWAP_EXAMPLE_CHAIN[index], word),
  );

  assert.deepEqual(
    transitions.map(({ removedLetters, addedLetters }) => [removedLetters, addedLetters]),
    [
      ["PP", "MB"],
      ["UB", "AV"],
      ["MV", "NT"],
      ["EL", "CO"],
    ],
  );
  assert.ok(transitions.every(({ addedLetterIndexes }) => addedLetterIndexes.length === 2));
});
