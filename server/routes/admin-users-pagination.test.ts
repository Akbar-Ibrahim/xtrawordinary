import assert from "node:assert/strict";
import test from "node:test";
import type { Express } from "express";
import { initStorage, storage } from "../storage";
import { registerAdminRoutes } from "./admin.routes";

process.env.STORAGE_MODE = "memory";

type Handler = (req: any, res: any) => Promise<unknown> | unknown;

function captureAdminHandlers() {
  const handlers = new Map<string, Handler>();
  const app = {
    get(path: string, ...routeHandlers: Handler[]) {
      handlers.set(`GET ${path}`, routeHandlers.at(-1)!);
      return this;
    },
    post() { return this; },
    patch() { return this; },
    delete() { return this; },
  };
  registerAdminRoutes(app as unknown as Express);
  return handlers;
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: undefined as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
}

test("admin user and online endpoints return page rows with independent total counts", async () => {
  await initStorage();
  const marker = `pg${Date.now().toString().slice(-6)}`;
  const now = new Date().toISOString();
  const firstUser = await storage.createUser({
    email: `${marker}-one@example.com`,
    name: `${marker} One`,
    username: `${marker}-one`,
    usernameNormalized: `${marker}-one`,
    passwordHash: "not-returned",
    googleId: null,
    emailVerified: true,
    avatarUrl: null,
    isAdmin: false,
    isBanned: false,
    isPremium: false,
    lastActiveAt: now,
  });
  const secondUser = await storage.createUser({
    email: `${marker}-two@example.com`,
    name: `${marker} Two`,
    username: `${marker}-two`,
    usernameNormalized: `${marker}-two`,
    passwordHash: "not-returned",
    googleId: null,
    emailVerified: true,
    avatarUrl: null,
    isAdmin: false,
    isBanned: false,
    isPremium: false,
    lastActiveAt: now,
  });
  await storage.recordUserActivity(firstUser.id, now);
  await storage.recordUserActivity(secondUser.id, now);

  const handlers = captureAdminHandlers();
  const usersHandler = handlers.get("GET /api/admin/users/page");
  const onlineHandler = handlers.get("GET /api/admin/online-users");
  assert.ok(usersHandler);
  assert.ok(onlineHandler);

  const usersResponse = responseRecorder();
  await usersHandler(
    { query: { search: marker, page: "2", pageSize: "1" } },
    usersResponse,
  );
  assert.equal(usersResponse.statusCode, 200);
  assert.equal(usersResponse.body.total, 2);
  assert.equal(usersResponse.body.users.length, 1);
  assert.equal(usersResponse.body.page, 2);
  assert.equal(usersResponse.body.users[0].lastActiveAt, now);
  assert.equal("passwordHash" in usersResponse.body.users[0], false);

  const onlineResponse = responseRecorder();
  await onlineHandler(
    { query: { page: "2", pageSize: "1" } },
    onlineResponse,
  );
  assert.equal(onlineResponse.statusCode, 200);
  assert.equal(onlineResponse.body.total, 2);
  assert.equal(onlineResponse.body.users.length, 1);
  assert.equal(onlineResponse.body.page, 2);

  await storage.deleteUser(firstUser.id);
  await storage.deleteUser(secondUser.id);
});
