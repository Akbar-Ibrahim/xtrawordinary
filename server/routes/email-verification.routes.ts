import type { Express, Request } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { storage as defaultStorage, type IStorage } from "../storage";
import { isEmailDeliveryConfigured, sendVerificationEmail } from "../services/email";
import { registerSchema } from "../validation/validators";
import { authLimiter, emailVerificationLimiter } from "../middleware/security";
import { normalizeUsername } from "@shared/usernames";
import { recordRegistrationAnalytics } from "./analytics.routes";

const PENDING_EMAIL_VERIFICATION_USER_ID = "pendingEmailVerificationUserId";
const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

type VerificationMailer = {
  isConfigured(): boolean;
  send(to: string, token: string): Promise<boolean>;
};

type EmailVerificationRouteDependencies = {
  storage?: IStorage;
  mailer?: VerificationMailer;
  recordRegistration?: (req: Request, userId: number) => void | Promise<void>;
};

function sanitizeUser(user: any) {
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerified,
    name: user.name,
    username: user.username,
    avatarUrl: user.avatarUrl ?? null,
    bio: user.bio ?? null,
    isAdmin: user.isAdmin,
    isPremium: user.isPremium,
    hideActivity: user.hideActivity ?? false,
    createdAt: user.createdAt,
  };
}

function createVerificationToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function tokenExpiry(): string {
  return new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS).toISOString();
}

function sendLoginResponse(req: Request, res: any, user: any): void {
  req.logIn(user, (error) => {
    if (error) {
      console.error("[Auth] Email verified, but session sign-in failed:", error);
      return res.json({
        signedIn: false,
        message: "Your email is verified. Please sign in to continue.",
      });
    }

    return res.json({
      user: sanitizeUser(user),
      signedIn: true,
      message: "Your email is verified and you're signed in.",
    });
  });
}

export function registerEmailVerificationRoutes(
  app: Express,
  dependencies: EmailVerificationRouteDependencies = {},
): void {
  const store = dependencies.storage ?? defaultStorage;
  const mailer = dependencies.mailer ?? {
    isConfigured: isEmailDeliveryConfigured,
    send: sendVerificationEmail,
  };
  const recordRegistration = dependencies.recordRegistration ?? recordRegistrationAnalytics;

  app.post("/api/auth/register", authLimiter, async (req, res) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors[0].message });
      }

      if (!mailer.isConfigured()) {
        return res.status(503).json({
          error: "Email verification is temporarily unavailable. Please try again later.",
        });
      }

      const { email, username, password } = parsed.data;
      const existing = await store.getUserByEmail(email);
      if (existing) return res.status(409).json({ error: "Email already registered" });

      const usernameNormalized = normalizeUsername(username);
      if (await store.getUserByUsername(usernameNormalized)) {
        return res.status(409).json({ error: "That username is already taken" });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await store.createUser({
        email,
        name: usernameNormalized,
        username: usernameNormalized,
        usernameNormalized,
        passwordHash,
        googleId: null,
        emailVerified: false,
        avatarUrl: null,
        isAdmin: !!(
          process.env.ADMIN_EMAIL
          && email.toLowerCase() === process.env.ADMIN_EMAIL.trim().toLowerCase()
        ),
        isBanned: false,
        isPremium: false,
      });

      void Promise.resolve(recordRegistration(req, user.id)).catch((error) => {
        console.error("[Auth] Failed to record registration analytics:", error);
      });
      (req.session as any)[PENDING_EMAIL_VERIFICATION_USER_ID] = user.id;

      let verificationEmailSent = false;
      try {
        const token = createVerificationToken();
        await store.createEmailVerificationToken(user.id, token, tokenExpiry());
        verificationEmailSent = await mailer.send(email, token);
      } catch (error) {
        console.error("[Auth] Failed to prepare verification email:", error);
      }

      return res.status(201).json({
        email,
        verificationEmailSent,
        message: verificationEmailSent
          ? `A verification link was sent to ${email}.`
          : "Your account was created, but we couldn't send the verification email. Try resending it.",
      });
    } catch (error: any) {
      if (error?.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ error: "That username or email is already registered" });
      }
      console.error("[Auth] Registration failed:", error);
      return res.status(500).json({ error: "Registration failed" });
    }
  });

  app.post("/api/auth/resend-verification", emailVerificationLimiter, async (req, res) => {
    const requestedEmail = typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
    if (!requestedEmail) {
      return res.json({
        message: "If your account is awaiting verification, a fresh link will be sent.",
      });
    }

    if (!mailer.isConfigured()) {
      return res.status(503).json({
        error: "Email delivery is temporarily unavailable. Please try again later.",
      });
    }

    try {
      const sessionUserId = Number((req.session as any)?.[PENDING_EMAIL_VERIFICATION_USER_ID]);
      const sessionUser = Number.isInteger(sessionUserId) && sessionUserId > 0
        ? await store.getUserById(sessionUserId)
        : undefined;
      const user = sessionUser?.email.toLowerCase() === requestedEmail
        ? sessionUser
        : await store.getUserByEmail(requestedEmail);
      if (!user || user.emailVerified) {
        if (user && user.emailVerified && sessionUserId === user.id) {
          delete (req.session as any)[PENDING_EMAIL_VERIFICATION_USER_ID];
        }
        return res.json({
          message: "If your account is awaiting verification, a fresh link will be sent.",
        });
      }

      const token = createVerificationToken();
      await store.createEmailVerificationToken(user.id, token, tokenExpiry());
      const sent = await mailer.send(user.email, token);
      if (!sent) {
        await store.deleteEmailVerificationToken(token);
        if (sessionUserId === user.id) {
          return res.status(503).json({
            error: "We couldn't send the verification email. Check the email setup and try again.",
          });
        }
        return res.json({
          message: "If your account is awaiting verification, a fresh link will be sent.",
        });
      }

      await store.deleteEmailVerificationTokensForUserExcept(user.id, token);
      return res.json({
        message: "If your account is awaiting verification, a fresh link will be sent.",
      });
    } catch (error) {
      console.error("[Auth] Failed to resend verification email:", error);
      return res.status(503).json({
        error: "We couldn't send the verification email. Please try again later.",
      });
    }
  });

  app.post("/api/auth/verify-email", async (req, res) => {
    try {
      const token = typeof req.body?.token === "string" ? req.body.token : "";
      if (!token) return res.status(400).json({ error: "Token is required" });

      const record = await store.getEmailVerificationToken(token);
      if (!record) return res.status(400).json({ error: "Invalid or expired token" });
      if (new Date(record.expiresAt) < new Date()) {
        await store.deleteEmailVerificationToken(token);
        return res.status(400).json({ error: "Token has expired" });
      }

      const user = await store.updateUser(record.userId, { emailVerified: true });
      await store.deleteEmailVerificationTokensForUser(record.userId);
      delete (req.session as any)?.[PENDING_EMAIL_VERIFICATION_USER_ID];
      if (!user) return res.status(400).json({ error: "Account not found" });

      return sendLoginResponse(req, res, user);
    } catch (error) {
      console.error("[Auth] Email verification failed:", error);
      return res.status(500).json({ error: "Verification failed" });
    }
  });
}
