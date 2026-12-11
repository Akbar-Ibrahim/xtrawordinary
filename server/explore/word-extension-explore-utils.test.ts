import assert from "node:assert/strict";
import test from "node:test";
import {
  countWordExtensionLetters,
  createWordExtensionExplorePage,
} from "./word-extension-explore-utils";
import {
  wordExtensionExploreMemorySource,
} from "./word-extension-explore-memory";
import { WordExtensionExploreWordNotFoundError } from "./word-extension-explore-types";

test("counts repeated base letters independently", () => {
  assert.deepEqual([...countWordExtensionLetters("BOOK")], [
    ["B", 1],
    ["O", 2],
    ["K", 1],
  ]);
});

test("matches all required letters and the selected exact extension length", () => {
  const result = createWordExtensionExplorePage(
    "BOOK",
    1,
    ["BOOKS", "BOO", "BOOKED", "BOKES"],
    50,
    undefined,
    "preview",
  );

  assert.deepEqual(result.items, [{ word: "BOOKS", lettersAdded: 1 }]);
});

test("blank amount includes all longer extensions, including more than four letters", () => {
  const result = createWordExtensionExplorePage(
    "BOOK",
    null,
    ["BOOKS", "BOOKED", "BOOKKEEPER", "BOOK"],
    50,
    undefined,
    "preview",
  );

  assert.deepEqual(result.items, [
    { word: "BOOKED", lettersAdded: 2 },
    { word: "BOOKKEEPER", lettersAdded: 6 },
    { word: "BOOKS", lettersAdded: 1 },
  ]);
});

test("accepts an arbitrary positive exact increase", () => {
  const result = createWordExtensionExplorePage(
    "A",
    10,
    ["ABCDEFGHIJK", "ABCDEFGHIJ", "ABC"],
    50,
    undefined,
    "preview",
  );

  assert.deepEqual(result.items, [{ word: "ABCDEFGHIJK", lettersAdded: 10 }]);
});

test("rejects nonpositive, fractional, or unsafe added-letter amounts", () => {
  for (const amount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER]) {
    assert.throws(
      () => createWordExtensionExplorePage("CARE", amount, [], 50, undefined, "preview"),
      /positive whole number/i,
    );
  }
});

test("paginates matches with a cursor scoped to the base word and extension amount", () => {
  const words = ["BOOKS", "BOOKED", "BOOKER"];
  const first = createWordExtensionExplorePage("BOOK", null, words, 2, undefined, "preview");
  assert.equal(first.page.hasMore, true);

  const next = createWordExtensionExplorePage(
    "BOOK",
    null,
    words,
    2,
    first.page.nextCursor ?? undefined,
    "preview",
  );
  assert.deepEqual(next.items.map(({ word }) => word), ["BOOKS"]);
  assert.throws(
    () => createWordExtensionExplorePage("CARE", null, words, 2, first.page.nextCursor ?? undefined, "preview"),
    /cursor/i,
  );
});

test("preview distinguishes unknown words from known words with no extensions", async () => {
  await assert.rejects(
    () => wordExtensionExploreMemorySource.search("NOTAWORD", 1, 50),
    WordExtensionExploreWordNotFoundError,
  );

  const empty = await wordExtensionExploreMemorySource.search("AMOUNT", 1, 50);
  assert.equal(empty.source, "preview");
  assert.deepEqual(empty.items, []);

  const match = await wordExtensionExploreMemorySource.search("AM", 4, 50);
  assert.ok(match.items.some(({ word }) => word === "AMOUNT" && word.length === 6));
});
