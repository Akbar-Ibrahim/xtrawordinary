import { Resend } from "resend";

const FROM_EMAIL = process.env.FROM_EMAIL || "xtraWordinary <noreply@xtrawordinary.app>";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  })[character]!);
}

function getApplicationUrl(): string | null {
  const configuredUrl = process.env.APP_URL?.trim();
  const replitDevDomain = process.env.REPLIT_DEV_DOMAIN?.trim();
  const appUrl = configuredUrl
    || (process.env.NODE_ENV !== "production" && replitDevDomain ? `https://${replitDevDomain}` : null)
    || (process.env.NODE_ENV === "production" ? null : "http://localhost:5000");

  if (!appUrl) return null;

  try {
    const parsed = new URL(appUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  return apiKey ? new Resend(apiKey) : null;
}

export function isEmailDeliveryConfigured(): boolean {
  return Boolean(getResendClient() && getApplicationUrl());
}

export async function sendContactReply(to: string, subject: string | null, message: string): Promise<boolean> {
  const resend = getResendClient();
  if (!resend) {
    console.error("[Email] Cannot send contact reply: RESEND_API_KEY is not configured");
    return false;
  }

  try {
    const result = await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject: `Re: ${subject || "Your message to xtraWordinary"}`,
      text: message,
      html: `<div style="white-space:pre-wrap">${escapeHtml(message)}</div>`,
    });
    if (result.error) {
      console.error("[Email] Failed to send contact reply:", result.error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[Email] Failed to send contact reply:", error);
    return false;
  }
}

export async function sendVerificationEmail(to: string, token: string): Promise<boolean> {
  const resend = getResendClient();
  const appUrl = getApplicationUrl();
  if (!resend || !appUrl) {
    console.error("[Email] Cannot send verification email: Resend or APP_URL is not configured");
    return false;
  }

  const verifyUrl = new URL("/verify-email", appUrl);
  verifyUrl.searchParams.set("token", token);

  try {
    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject: "Verify your xtraWordinary email",
      text: `Welcome to xtraWordinary! Verify your email address: ${verifyUrl.toString()}\n\nThis link expires in 24 hours. If you didn't create an account, you can ignore this email.`,
      html: `
        <h2>Welcome to xtraWordinary!</h2>
        <p>Click the link below to verify your email address:</p>
        <p><a href="${verifyUrl.toString()}">Verify Email</a></p>
        <p>This link expires in 24 hours.</p>
        <p>If you didn't create an account, you can ignore this email.</p>
      `,
    });
    if (error) {
      console.error("[Email] Failed to send verification email:", error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[Email] Failed to send verification email:", error);
    return false;
  }
}

export async function sendPasswordResetEmail(to: string, token: string): Promise<boolean> {
  const resend = getResendClient();
  const appUrl = getApplicationUrl();
  if (!resend || !appUrl) {
    console.error("[Email] Cannot send password reset email: Resend or APP_URL is not configured");
    return false;
  }

  const resetUrl = new URL("/reset-password", appUrl);
  resetUrl.searchParams.set("token", token);

  try {
    const { error } = await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject: "Reset your xtraWordinary password",
      text: `Reset your xtraWordinary password: ${resetUrl.toString()}\n\nThis link expires in 1 hour. If you didn't request this, you can ignore this email.`,
      html: `
        <h2>Password Reset</h2>
        <p>Click the link below to reset your password:</p>
        <p><a href="${resetUrl.toString()}">Reset Password</a></p>
        <p>This link expires in 1 hour.</p>
        <p>If you didn't request this, you can ignore this email.</p>
      `,
    });
    if (error) {
      console.error("[Email] Failed to send password reset email:", error);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[Email] Failed to send password reset email:", error);
    return false;
  }
}
