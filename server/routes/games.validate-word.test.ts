import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { MemStorage } from "../mem-storage";
import { initStorage } from "../storage";
import { registerGamesRoutes } from "./games.routes";

const TEST_USER_ID = 9876543;

test("word validation keeps legacy behavior and applies Custom Play and saved Quiz length rules", async () => {
  const previousStorageMode = process.env.STORAGE_MODE;
  process.env.STORAGE_MODE = "memory";
  let testStorage: MemStorage;
  try {
    const initializedStorage = await initStorage();
    assert.ok(initializedStorage instanceof MemStorage);
    testStorage = initializedStorage;
  } finally {
    if (previousStorageMode === undefined) delete process.env.STORAGE_MODE;
    else process.env.STORAGE_MODE = previousStorageMode;
  }

  const dictionary = await testStorage.getWordDictionary();
  const fourLetterWord = dictionary.find((word) => word.length === 4);
  const fiveLetterWord = dictionary.find((word) => word.length === 5);
  assert.ok(fourLetterWord);
  assert.ok(fiveLetterWord);

  const quiz = await testStorage.createQuizSession({
    creatorId: TEST_USER_ID,
    gameSlug: "letter-hunt",
    title: "Saved length constraint",
    shareCode: "LENRULE1",
    params: { wordLengthConstraint: { mode: "exact", length: 5 } },
  });
  const frequencyQuiz = await testStorage.createQuizSession({
    creatorId: TEST_USER_ID,
    gameSlug: "letter-frequency",
    title: "Letter Frequency length constraint",
    shareCode: "LENRULE2",
    params: { wordLengthConstraint: { mode: "exact", length: 5 } },
  });
  const positionQuiz = await testStorage.createQuizSession({
    creatorId: TEST_USER_ID,
    gameSlug: "letter-position",
    title: "Letter Position length constraint",
    shareCode: "LENRULE3",
    params: {
      position: 5,
      wordLengthConstraint: { mode: "maximum", maxLength: 5 },
    },
  });

  const app = express();
  app.use(express.json());
  registerGamesRoutes(app);
  const server = app.listen(0);
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No test server port");
    const url = `http://127.0.0.1:${address.port}/api/games/validate-word`;
    const post = async (body: Record<string, unknown>) => {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() as { valid: boolean; message?: string } };
    };

    assert.equal((await post({ word: fiveLetterWord })).body.valid, true);

    const customMismatch = await post({
      word: fiveLetterWord,
      gameSlug: "letter-hunt",
      wordLengthConstraint: { mode: "exact", length: 4 },
    });
    assert.equal(customMismatch.status, 200);
    assert.equal(customMismatch.body.valid, false);
    assert.match(customMismatch.body.message ?? "", /exactly 4 letters/i);

    const savedQuizMatch = await post({
      word: fiveLetterWord,
      quizCode: quiz.shareCode,
      wordLengthConstraint: { mode: "exact", length: 4 },
    });
    assert.equal(savedQuizMatch.body.valid, true);

    const savedQuizMismatch = await post({
      word: fourLetterWord,
      quizCode: quiz.shareCode,
      wordLengthConstraint: { mode: "exact", length: 4 },
    });
    assert.equal(savedQuizMismatch.body.valid, false);
    assert.match(savedQuizMismatch.body.message ?? "", /exactly 5 letters/i);

    const frequencyMismatch = await post({
      word: fourLetterWord,
      quizCode: frequencyQuiz.shareCode,
    });
    assert.equal(frequencyMismatch.body.valid, false);
    assert.match(frequencyMismatch.body.message ?? "", /exactly 5 letters/i);
    assert.equal((await post({ word: fiveLetterWord, quizCode: frequencyQuiz.shareCode })).body.valid, true);

    const positionCustomTooShort = await post({
      word: fourLetterWord,
      gameSlug: "letter-position",
      position: 5,
      wordLengthConstraint: { mode: "maximum", maxLength: 5 },
    });
    assert.equal(positionCustomTooShort.body.valid, false);
    assert.match(positionCustomTooShort.body.message ?? "", /at least 5 letters/i);

    const positionQuizTooShort = await post({
      word: fourLetterWord,
      quizCode: positionQuiz.shareCode,
    });
    assert.equal(positionQuizTooShort.body.valid, false);
    assert.match(positionQuizTooShort.body.message ?? "", /at least 5 letters/i);
    assert.equal((await post({ word: fiveLetterWord, quizCode: positionQuiz.shareCode })).body.valid, true);

    const invalidCustomPositionRule = await post({
      word: fiveLetterWord,
      gameSlug: "letter-position",
      position: 5,
      wordLengthConstraint: { mode: "maximum", maxLength: 4 },
    });
    assert.equal(invalidCustomPositionRule.status, 400);
    assert.match(invalidCustomPositionRule.body.message ?? "", /at least 5/i);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
