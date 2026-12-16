import assert from "node:assert/strict";
import test from "node:test";
import { MemStorage } from "./mem-storage";

test("completion message storage paginates, filters, and archives without losing rows", async () => {
  const store = new MemStorage();
  const firstPage = await store.getCompletionMessagesPage(
    { performanceTier: "under-20", isActive: true },
    0,
    25,
  );
  assert.equal(firstPage.total, 236);
  assert.equal(firstPage.items.length, 25);

  const created = await store.createCompletionMessage({
    message: "A custom test message.",
    performanceTier: "20-49",
    outcome: null,
  });
  assert.equal(created.message, "A custom test message.");

  const updated = await store.updateCompletionMessage(created.id, {
    message: "Updated custom test message.",
    outcome: "win",
  });
  assert.equal(updated?.message, "Updated custom test message.");
  assert.equal(updated?.outcome, "win");

  await store.updateCompletionMessage(created.id, { isActive: false });
  const activeMessages = await store.getCompletionMessagesPage(
    { performanceTier: "20-49", isActive: true },
    0,
    100,
  );
  assert.equal(activeMessages.total, 200);

  const includingRemoved = await store.getCompletionMessagesPage(
    { performanceTier: "20-49" },
    0,
    500,
  );
  assert.equal(includingRemoved.total, 201);
  assert.equal(includingRemoved.items.find((item) => item.id === created.id)?.isActive, false);
});
