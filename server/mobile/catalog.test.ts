import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { gamesData } from "../game-data";
import { MemStorage } from "../mem-storage";
import { initStorage } from "../storage";
import { buildMobileGameCatalog, MOBILE_GAME_SLUGS } from "./catalog";
import { registerMobileRoutes } from "./index";

test("mobile game catalogue contains only the curated games in the configured order", () => {
  const catalog = buildMobileGameCatalog(gamesData);

  assert.deepEqual(
    catalog.map((game) => game.slug),
    MOBILE_GAME_SLUGS,
  );
  assert.equal(catalog.find((game) => game.slug === "progressive-reveal")?.name, "Word Reveal: Tile Tap");
  assert.equal(catalog.find((game) => game.slug === "letter-balance")?.name, "Vowel & Consonant");
  assert.equal(catalog.find((game) => game.slug === "no-repeats")?.wordTarget, undefined);
  assert.equal(catalog.some((game) => "playCount" in game), false);
});

test("mobile catalogue omits stale No Repeats targets from persisted game config", () => {
  const catalog = buildMobileGameCatalog(
    gamesData.map((game) =>
      game.slug === "no-repeats" ? { ...game, wordTarget: 15 } : game,
    ),
  );

  assert.equal(catalog.find((game) => game.slug === "no-repeats")?.wordTarget, undefined);
});

test("mobile game catalogue excludes games marked inactive", () => {
  const catalog = buildMobileGameCatalog(
    gamesData.map((game) =>
      game.slug === "word-fusion" ? { ...game, isActive: false } : game,
    ),
  );

  assert.equal(catalog.some((game) => game.slug === "word-fusion"), false);
  assert.equal(catalog.length, MOBILE_GAME_SLUGS.length - 1);
});

test("GET /api/mobile/games returns the versioned curated catalogue", async () => {
  const previousStorageMode = process.env.STORAGE_MODE;
  process.env.STORAGE_MODE = "memory";
  let testStorage;
  try {
    testStorage = await initStorage();
    assert.ok(testStorage instanceof MemStorage);
  } finally {
    if (previousStorageMode === undefined) delete process.env.STORAGE_MODE;
    else process.env.STORAGE_MODE = previousStorageMode;
  }

  const app = express();
  registerMobileRoutes(app);
  const server = app.listen(0);
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No test server port");

    const response = await fetch(`http://127.0.0.1:${address.port}/api/mobile/games`);
    assert.equal(response.status, 200);
    const body = await response.json() as {
      version: number;
      games: Array<{ slug: string }>;
    };
    assert.equal(body.version, 1);
    assert.deepEqual(body.games.map((game) => game.slug), MOBILE_GAME_SLUGS);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
