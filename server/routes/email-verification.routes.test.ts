import assert from "node:assert/strict";
import test from "node:test";
import type { Express } from "express";
import { MemStorage } from "../mem-storage";
import { registerEmailVerificationRoutes } from "./email-verification.routes";

type Handler = (req: any, res: any) => Promise<unknown> | unknown;
type Mailer = {
  configured: boolean;
  sentTokens: string[];
  sendResult: boolean;
};

function createRouteHandlers(storage: MemStorage, mailer: Mailer) {
  const handlers = new Map<string, Handler>();
  const app = {
    post(path: string, ...routeHandlers: Handler[]) {
      handlers.set(path, routeHandlers.at(-1)!);
      return this;
    },
  };

  registerEmailVerificationRoutes(app as unknown as Express, {
    storage,
    mailer: {
      isConfigured: () => mailer.configured,
      send: async (_to, token) => {
        mailer.sentTokens.push(token);
        return mailer.sendResult;
      },
    },
    recordRegistration: () => {},
  });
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

function signupRequest(email: string, username: string) {
  return {
    body: { email, username, password: "password123" },
    session: {},
  };
}

function newMailer(overrides: Partial<Mailer> = {}): Mailer {
  return {
    configured: true,
    sentTokens: [],
    sendResult: true,
    ...overrides,
  };
}

test("registration refuses to create an account when verification email is unavailable", async () => {
  const storage = new MemStorage();
  const handlers = createRouteHandlers(storage, newMailer({ configured: false }));
  const response = responseRecorder();
  const email = "mail-off@example.com";

  await handlers.get("/api/auth/register")!(signupRequest(email, "mail_off_user"), response);

  assert.equal(response.statusCode, 503);
  assert.equal(await storage.getUserByEmail(email), undefined);
});

test("registration keeps a created account unverified when Resend delivery fails", async () => {
  const storage = new MemStorage();
  const mailer = newMailer({ sendResult: false });
  const handlers = createRouteHandlers(storage, mailer);
  const request = signupRequest("delivery-failed@example.com", "delivery_failed");
  const response = responseRecorder();

  await handlers.get("/api/auth/register")!(request, response);

  const user = await storage.getUserByEmail(request.body.email);
  assert.equal(response.statusCode, 201);
  assert.equal(response.body.verificationEmailSent, false);
  assert.equal(user?.emailVerified, false);
  assert.equal((request.session as any).pendingEmailVerificationUserId, user?.id);
  assert.ok(await storage.getEmailVerificationToken(mailer.sentTokens[0]));
});

test("resending rotates the pending verification token", async () => {
  const storage = new MemStorage();
  const mailer = newMailer();
  const handlers = createRouteHandlers(storage, mailer);
  const request = signupRequest("resend@example.com", "resend_user");
  await handlers.get("/api/auth/register")!(request, responseRecorder());
  const oldToken = mailer.sentTokens[0];

  const response = responseRecorder();
  await handlers.get("/api/auth/resend-verification")!(request, response);

  const newToken = mailer.sentTokens[1];
  assert.equal(response.statusCode, 200);
  assert.notEqual(newToken, oldToken);
  assert.equal(await storage.getEmailVerificationToken(oldToken), undefined);
  assert.ok(await storage.getEmailVerificationToken(newToken));
});

test("failed resend leaves the previously delivered verification link valid", async () => {
  const storage = new MemStorage();
  const mailer = newMailer();
  const handlers = createRouteHandlers(storage, mailer);
  const request = signupRequest("retry@example.com", "retry_user");
  await handlers.get("/api/auth/register")!(request, responseRecorder());
  const originalToken = mailer.sentTokens[0];
  mailer.sendResult = false;

  const response = responseRecorder();
  await handlers.get("/api/auth/resend-verification")!(request, response);

  assert.equal(response.statusCode, 503);
  assert.ok(await storage.getEmailVerificationToken(originalToken));
  assert.equal(await storage.getEmailVerificationToken(mailer.sentTokens[1]), undefined);
});

test("existing unverified accounts can request a fresh link without the original signup session", async () => {
  const storage = new MemStorage();
  const mailer = newMailer();
  const handlers = createRouteHandlers(storage, mailer);
  const user = await storage.createUser({
    email: "legacy-unverified@example.com",
    name: "Legacy User",
    username: "legacy_user",
    usernameNormalized: "legacy_user",
    passwordHash: "hashed-password",
    googleId: null,
    emailVerified: false,
    avatarUrl: null,
    isAdmin: false,
    isBanned: false,
    isPremium: false,
  });
  const oldToken = "old-verification-token";
  await storage.createEmailVerificationToken(
    user.id,
    oldToken,
    new Date(Date.now() + 60_000).toISOString(),
  );

  const response = responseRecorder();
  await handlers.get("/api/auth/resend-verification")!({
    body: { email: user.email },
    session: {},
  }, response);

  const newToken = mailer.sentTokens[0];
  assert.equal(response.statusCode, 200);
  assert.equal(await storage.getEmailVerificationToken(oldToken), undefined);
  assert.ok(await storage.getEmailVerificationToken(newToken));
});

test("verification signs the user in and invalidates outstanding links", async () => {
  const storage = new MemStorage();
  const mailer = newMailer();
  const handlers = createRouteHandlers(storage, mailer);
  const request = signupRequest("verify@example.com", "verify_user");
  await handlers.get("/api/auth/register")!(request, responseRecorder());
  const token = mailer.sentTokens[0];
  let loggedInUser: any;
  (request as any).logIn = (user: unknown, callback: (error?: Error | null) => void) => {
    loggedInUser = user;
    callback(null);
  };

  const response = responseRecorder();
  await handlers.get("/api/auth/verify-email")!({ ...request, body: { token } }, response);

  const user = await storage.getUserByEmail(request.body.email);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.signedIn, true);
  assert.equal(response.body.user.emailVerified, true);
  assert.equal(user?.emailVerified, true);
  assert.equal(loggedInUser?.id, user?.id);
  assert.equal(await storage.getEmailVerificationToken(token), undefined);
  assert.equal((request.session as any).pendingEmailVerificationUserId, undefined);
});

test("verification still succeeds if automatic sign-in fails and asks the user to sign in", async () => {
  const storage = new MemStorage();
  const mailer = newMailer();
  const handlers = createRouteHandlers(storage, mailer);
  const request = signupRequest("session-failed@example.com", "session_failed");
  await handlers.get("/api/auth/register")!(request, responseRecorder());
  const token = mailer.sentTokens[0];
  const response = responseRecorder();

  await handlers.get("/api/auth/verify-email")!({
    ...request,
    body: { token },
    logIn: (_user: unknown, callback: (error?: Error | null) => void) => callback(new Error("session unavailable")),
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.signedIn, false);
  assert.match(response.body.message, /Please sign in/);
  assert.equal((await storage.getUserByEmail(request.body.email))?.emailVerified, true);
});
