import assert from "node:assert/strict";
import test from "node:test";
import {
  getCompletionMessagePerformanceTier,
  getCompletionMessageSelection,
  getPerformanceCompletionMessage,
  getCompletionMessage,
  getCompletionMessageForRun,
  STATIC_COMPLETION_MESSAGE_SEED,
  COMPLETION_MESSAGE_PERFORMANCE_TIER_COUNTS,
  COMPLETION_MESSAGES_BY_PERFORMANCE_TIER,
  UNASSIGNED_COMPLETION_MESSAGES,
} from "./completion-messages";

test("completion messages are grouped without losing or duplicating entries", () => {
  const groupedEntries = [
    ...Object.values(COMPLETION_MESSAGES_BY_PERFORMANCE_TIER).flatMap(({ win, loss }) => [
      ...win,
      ...loss,
    ]),
    ...UNASSIGNED_COMPLETION_MESSAGES.win,
    ...UNASSIGNED_COMPLETION_MESSAGES.loss,
  ];
  assert.equal(groupedEntries.length, 1154);

  const uniqueCopy = new Set(groupedEntries.map(({ message }) => message.trim().toLowerCase()));
  assert.equal(uniqueCopy.size, groupedEntries.length);

  for (const sourcePool of ["win", "loss"] as const) {
    const indexes = groupedEntries
      .filter((entry) => entry.sourcePool === sourcePool)
      .map((entry) => entry.sourceIndex);
    const expectedCount = sourcePool === "win" ? 878 : 276;

    assert.equal(indexes.length, expectedCount);
    assert.deepEqual(
      [...indexes].sort((left, right) => left - right),
      Array.from({ length: expectedCount }, (_, index) => index),
    );
  }
});

test("completion message tier counts reflect the current editorial grouping", () => {
  assert.deepEqual(COMPLETION_MESSAGE_PERFORMANCE_TIER_COUNTS, {
    "under-20": 236,
    "20-49": 200,
    "50-69": 200,
    "70-100": 200,
    "over-100": 200,
    unassigned: 118,
  });
});

test("static seed rows retain each message's performance tier and legacy pool", () => {
  assert.equal(STATIC_COMPLETION_MESSAGE_SEED.length, 1154);
  assert.equal(
    new Set(STATIC_COMPLETION_MESSAGE_SEED.map(({ sourceKey }) => sourceKey)).size,
    STATIC_COMPLETION_MESSAGE_SEED.length,
  );
  assert.ok(STATIC_COMPLETION_MESSAGE_SEED.every(
    ({ performanceTier, outcome }) => performanceTier !== null || outcome !== null,
  ));
});

test("performance tier boundaries match completed-word counts", () => {
  assert.equal(getCompletionMessagePerformanceTier(0), "under-20");
  assert.equal(getCompletionMessagePerformanceTier(19), "under-20");
  assert.equal(getCompletionMessagePerformanceTier(20), "20-49");
  assert.equal(getCompletionMessagePerformanceTier(49), "20-49");
  assert.equal(getCompletionMessagePerformanceTier(50), "50-69");
  assert.equal(getCompletionMessagePerformanceTier(69), "50-69");
  assert.equal(getCompletionMessagePerformanceTier(70), "70-100");
  assert.equal(getCompletionMessagePerformanceTier(100), "70-100");
  assert.equal(getCompletionMessagePerformanceTier(101), "over-100");
});

test("completion selectors attach the category needed for the database lookup", () => {
  const lossMessage = getCompletionMessage(false);
  assert.deepEqual(getCompletionMessageSelection(lossMessage), {
    kind: "outcome",
    outcome: "loss",
  });

  const tierMessage = getPerformanceCompletionMessage(70);
  assert.deepEqual(getCompletionMessageSelection(tierMessage), {
    kind: "performance",
    performanceTier: "70-100",
  });
});

test("performance selection uses the matching pool and preserves fixed-target selection", () => {
  const originalRandom = Math.random;
  Math.random = () => 0;
  try {
    const tier = getCompletionMessagePerformanceTier(20);
    const tierMessage = getPerformanceCompletionMessage(20);
    assert.ok(
      COMPLETION_MESSAGES_BY_PERFORMANCE_TIER[tier].win.some(({ message }) => message === tierMessage)
        || COMPLETION_MESSAGES_BY_PERFORMANCE_TIER[tier].loss.some(({ message }) => message === tierMessage),
    );

    const fixedTargetMessage = getCompletionMessageForRun({
      wordsCompleted: 20,
      isWin: true,
      wordCountTarget: 30,
      quizMode: true,
    });
    assert.match(fixedTargetMessage, /^Most distinguished!/);

    const openEndedMessage = getCompletionMessageForRun({
      wordsCompleted: 50,
      isWin: false,
      isOpenEndedClassic: true,
    });
    assert.ok(
      COMPLETION_MESSAGES_BY_PERFORMANCE_TIER["50-69"].win.some(({ message }) => message === openEndedMessage)
        || COMPLETION_MESSAGES_BY_PERFORMANCE_TIER["50-69"].loss.some(({ message }) => message === openEndedMessage),
    );

    const customPlayMessage = getCompletionMessageForRun({
      wordsCompleted: 101,
      isWin: false,
      wordCountTarget: null,
      quizMode: true,
      customPlay: true,
    });
    assert.ok(
      COMPLETION_MESSAGES_BY_PERFORMANCE_TIER["over-100"].win.some(({ message }) => message === customPlayMessage)
        || COMPLETION_MESSAGES_BY_PERFORMANCE_TIER["over-100"].loss.some(({ message }) => message === customPlayMessage),
    );

    const survivalMessage = getCompletionMessageForRun({
      wordsCompleted: 70,
      isWin: false,
      isSurvival: true,
      wordCountTarget: 30,
      quizMode: true,
    });
    assert.ok(
      COMPLETION_MESSAGES_BY_PERFORMANCE_TIER["70-100"].win.some(({ message }) => message === survivalMessage)
        || COMPLETION_MESSAGES_BY_PERFORMANCE_TIER["70-100"].loss.some(({ message }) => message === survivalMessage),
    );

  } finally {
    Math.random = originalRandom;
  }
});
