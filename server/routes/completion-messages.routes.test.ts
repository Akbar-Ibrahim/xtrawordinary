import assert from "node:assert/strict";
import test from "node:test";
import type { Express } from "express";
import { requireAdmin } from "../auth";
import { initStorage, storage } from "../storage";
import { registerCompletionMessageRoutes } from "./completion-messages.routes";

process.env.STORAGE_MODE = "memory";

type Handler = (req: any, res: any) => Promise<unknown> | unknown;

function captureRoutes() {
  const handlers = new Map<string, Handler[]>();
  const app = {
    get(path: string, ...routeHandlers: Handler[]) {
      handlers.set(`GET ${path}`, routeHandlers);
      return this;
    },
    post(path: string, ...routeHandlers: Handler[]) {
      handlers.set(`POST ${path}`, routeHandlers);
      return this;
    },
    patch(path: string, ...routeHandlers: Handler[]) {
      handlers.set(`PATCH ${path}`, routeHandlers);
      return this;
    },
    delete(path: string, ...routeHandlers: Handler[]) {
      handlers.set(`DELETE ${path}`, routeHandlers);
      return this;
    },
  };
  registerCompletionMessageRoutes(app as unknown as Express);
  return handlers;
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: undefined as any,
    headers: {} as Record<string, string>,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
}

test("public completion lookup reads a category; management routes require admin", async () => {
  await initStorage();
  const handlers = captureRoutes();
  const randomRoute = handlers.get("GET /api/completion-messages/random");
  const listRoute = handlers.get("GET /api/admin/completion-messages");
  const createRoute = handlers.get("POST /api/admin/completion-messages");
  const updateRoute = handlers.get("PATCH /api/admin/completion-messages/:id");
  const deleteRoute = handlers.get("DELETE /api/admin/completion-messages/:id");
  assert.ok(randomRoute);
  assert.ok(listRoute);
  assert.ok(createRoute);
  assert.ok(updateRoute);
  assert.ok(deleteRoute);
  assert.equal(listRoute[0], requireAdmin);
  assert.equal(createRoute[0], requireAdmin);
  assert.equal(updateRoute[0], requireAdmin);
  assert.equal(deleteRoute[0], requireAdmin);

  const randomResponse = responseRecorder();
  await randomRoute.at(-1)!({ query: { performanceTier: "20-49" } }, randomResponse);
  assert.equal(randomResponse.statusCode, 200);
  assert.equal(typeof randomResponse.body.message, "string");
  assert.equal(randomResponse.headers["Cache-Control"], "no-store");

  const listResponse = responseRecorder();
  await listRoute.at(-1)!({
    query: { performanceTier: "20-49", page: "2", pageSize: "25" },
  }, listResponse);
  assert.equal(listResponse.statusCode, 200);
  assert.equal(listResponse.body.total, 200);
  assert.equal(listResponse.body.items.length, 25);
  assert.equal(listResponse.body.page, 2);

  const invalidCreateResponse = responseRecorder();
  await createRoute.at(-1)!({ body: { message: "No category" } }, invalidCreateResponse);
  assert.equal(invalidCreateResponse.statusCode, 400);

  const createResponse = responseRecorder();
  await createRoute.at(-1)!({
    body: { message: "A new tier message.", performanceTier: "over-100" },
  }, createResponse);
  assert.equal(createResponse.statusCode, 201);
  const createdId = createResponse.body.id as number;

  const updateResponse = responseRecorder();
  await updateRoute.at(-1)!({
    params: { id: String(createdId) },
    body: { message: "An edited tier message." },
  }, updateResponse);
  assert.equal(updateResponse.statusCode, 200);
  assert.equal(updateResponse.body.message, "An edited tier message.");

  const removeResponse = responseRecorder();
  await deleteRoute.at(-1)!({ params: { id: String(createdId) } }, removeResponse);
  assert.equal(removeResponse.statusCode, 200);
  assert.equal(removeResponse.body.isActive, false);

  const inserted = await storage.getRandomCompletionMessage({ outcome: "win" });
  assert.equal(typeof inserted, "string");
});
