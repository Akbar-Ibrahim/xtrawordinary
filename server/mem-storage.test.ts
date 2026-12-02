import assert from "node:assert/strict";
import test from "node:test";
import { MemStorage } from "./mem-storage";

async function createUser(
  storage: MemStorage,
  email = "activity-update@example.com",
  lastActiveAt = "2026-10-22T18:42:13.000Z",
) {
  return storage.createUser({
    email,
    name: "Original Name",
    username: "activity_update",
    usernameNormalized: "activity_update",
    passwordHash: null,
    googleId: null,
    emailVerified: true,
    avatarUrl: null,
    isAdmin: false,
    isBanned: false,
    isPremium: false,
    lastActiveAt,
  });
}

test("updating an unrelated in-memory user field leaves activity unchanged", async () => {
  const storage = new MemStorage();
  const user = await createUser(storage);

  const updatedUser = await storage.updateUser(user.id, { name: "Updated Name" });

  assert.equal(updatedUser?.name, "Updated Name");
  assert.equal(updatedUser?.lastActiveAt, "2026-10-22T18:42:13.000Z");
});

test("clearing an in-memory user's activity timestamp stores and returns null", async () => {
  const storage = new MemStorage();
  const user = await createUser(storage);

  const updatedUser = await storage.updateUser(user.id, { lastActiveAt: null });

  assert.equal(updatedUser?.lastActiveAt, null);
  assert.equal((await storage.getUserById(user.id))?.lastActiveAt, null);
});

test("online-user query returns only users active since the cutoff without exposing auth fields", async () => {
  const storage = new MemStorage();
  const now = Date.now();
  const recent = await createUser(storage, "recent-activity@example.com", new Date(now - 30_000).toISOString());
  await createUser(storage, "recent-activity-two@example.com", new Date(now - 45_000).toISOString());
  await createUser(storage, "stale-activity@example.com", new Date(now - 10 * 60_000).toISOString());
  const cutoff = new Date(now - 2 * 60_000).toISOString();

  const result = await storage.getOnlineUsers(cutoff, 0, 1);

  assert.equal(result.total, 2);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, recent.id);
  assert.equal("passwordHash" in result.items[0], false);
});

test("admin user search paginates rows while preserving the total matching count", async () => {
  const storage = new MemStorage();
  const first = await createUser(storage, "admin-list-one@example.com");
  const second = await createUser(storage, "admin-list-two@example.com");
  const other = await createUser(storage, "other-user@example.com");
  await storage.updateUser(other.id, { name: "Different Person" });

  const result = await storage.getAdminUsers("original", 0, 1);

  assert.equal(result.total, 2);
  assert.equal(result.items.length, 1);
  assert.ok([first.id, second.id].includes(result.items[0].id));
});

test("popular games ranks recent game starts, combines modes, and ignores older events", async () => {
  const storage = new MemStorage();
  const now = Date.now();
  const recordStart = (gameSlug: string, gameMode: string, dedupeKey: string, occurredAt: string) =>
    storage.recordAnalyticsEvent({
      eventName: "game_start",
      visitorId: "popular-games-test",
      sessionId: "popular-games-session",
      dedupeKey,
      gameSlug,
      gameMode,
      occurredAt,
    });

  await recordStart("word-scramble", "timed", "popular-scramble-1", new Date(now - 1_000).toISOString());
  await recordStart("word-scramble", "untimed", "popular-scramble-2", new Date(now - 2_000).toISOString());
  await recordStart("word-chain", "timed", "popular-chain-1", new Date(now - 3_000).toISOString());
  await recordStart("word-chain", "timed", "popular-chain-old", new Date(now - 31 * 24 * 60 * 60 * 1000).toISOString());

  const popular = await storage.getPopularGames(
    new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString(),
    new Date(now + 1_000).toISOString(),
    5,
  );

  assert.deepEqual(
    popular.map(({ slug, starts }) => ({ slug, starts })),
    [
      { slug: "word-scramble", starts: 2 },
      { slug: "word-chain", starts: 1 },
    ],
  );
});
