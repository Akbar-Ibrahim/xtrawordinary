/**
 * Create verified test accounts directly in the configured MySQL database.
 *
 * Usage:
 *   npx tsx ./create-test-users.ts              # dry run (default)
 *   npx tsx ./create-test-users.ts --dry-run
 *   npx tsx ./create-test-users.ts --apply      # asks for a second confirmation
 *
 * Accounts are entered interactively; passwords are masked and never printed.
 * Verified accounts do not get email-verification-token rows. The app creates
 * a normal authenticated session later, when the user logs in.
 */

import "dotenv/config";
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { createInterface } from "node:readline/promises";
import { StringDecoder } from "node:string_decoder";
import { stdin, stdout } from "node:process";
import { normalizeUsername } from "@shared/usernames";
import { registerSchema } from "./server/validation/validators";
import { getMySQLConnectionConfig } from "./server/mysql-config";

interface PreparedUser {
  email: string;
  username: string;
  usernameNormalized: string;
  password: string;
}

interface ExistingUserRow extends RowDataPacket {
  email: string;
  username_normalized: string;
}

function getMode(args: string[]): "dry-run" | "apply" | "help" {
  if (args.includes("--help") || args.includes("-h")) return "help";
  const unknown = args.filter((arg) => !["--apply", "--dry-run"].includes(arg));
  if (unknown.length > 0) throw new Error(`Unknown argument(s): ${unknown.join(", ")}`);
  if (args.includes("--apply") && args.includes("--dry-run")) {
    throw new Error("Choose either --apply or --dry-run, not both.");
  }
  return args.includes("--apply") ? "apply" : "dry-run";
}

function printUsage(): void {
  console.log([
    "Create verified test users in the configured MySQL database.",
    "",
    "Usage:",
    "  npx tsx ./create-test-users.ts              Dry run (default)",
    "  npx tsx ./create-test-users.ts --dry-run    Check for conflicts without writing",
    "  npx tsx ./create-test-users.ts --apply      Create users after typed confirmation",
    "",
    "User details are entered interactively. Passwords are masked.",
  ].join("\n"));
}

async function askLine(prompt: string): Promise<string> {
  const readline = createInterface({ input: stdin, output: stdout });
  try {
    return await readline.question(prompt);
  } finally {
    readline.close();
  }
}

function askMasked(prompt: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Password entry requires an interactive terminal so it can be masked.");
  }

  return new Promise((resolve, reject) => {
    const decoder = new StringDecoder("utf8");
    let value = "";
    let complete = false;

    const finish = (error?: Error) => {
      if (complete) return;
      complete = true;
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };

    const onData = (buffer: Buffer) => {
      for (const character of decoder.write(buffer)) {
        if (character === "\u0003") {
          finish(new Error("Interrupted."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u007f" || character === "\b") {
          const characters = Array.from(value);
          if (characters.length > 0) {
            characters.pop();
            value = characters.join("");
            stdout.write("\b \b");
          }
          continue;
        }
        if (character >= " ") {
          value += character;
          stdout.write("*");
        }
      }
    };

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

function prepareUser(input: {
  email: string;
  username: string;
  password: string;
}): PreparedUser {
  const normalizedEmail = input.email.trim().toLowerCase();
  const parsed = registerSchema.safeParse({
    email: normalizedEmail,
    username: input.username.trim(),
    password: input.password,
  });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid user details.";
    throw new Error(message);
  }

  const usernameNormalized = normalizeUsername(parsed.data.username);
  return {
    email: parsed.data.email,
    username: usernameNormalized,
    usernameNormalized,
    password: parsed.data.password,
  };
}

async function collectUsers(): Promise<PreparedUser[]> {
  const users: PreparedUser[] = [];
  const emails = new Set<string>();
  const usernames = new Set<string>();

  while (true) {
    const email = (await askLine("Email (leave blank when finished): ")).trim();
    if (!email) break;

    const username = await askLine("Username: ");
    const password = await askMasked("Password: ");
    const confirmedPassword = await askMasked("Confirm password: ");
    if (password !== confirmedPassword) {
      throw new Error("The passwords did not match. No users were created.");
    }

    const user = prepareUser({ email, username, password });
    if (emails.has(user.email)) throw new Error(`Duplicate email in this batch: ${user.email}`);
    if (usernames.has(user.usernameNormalized)) {
      throw new Error(`Duplicate username in this batch: ${user.username}`);
    }
    emails.add(user.email);
    usernames.add(user.usernameNormalized);
    users.push(user);
    console.log(`Added ${user.username} to the pending batch.`);

    const addAnother = (await askLine("Add another user? [y/N]: ")).trim().toLowerCase();
    if (addAnother !== "y" && addAnother !== "yes") break;
  }

  if (users.length === 0) throw new Error("No users were entered.");
  return users;
}

async function assertUsersAreNew(
  connection: mysql.Connection,
  users: readonly PreparedUser[],
): Promise<void> {
  for (const user of users) {
    const [rows] = await connection.execute<ExistingUserRow[]>(
      `SELECT email, username_normalized
       FROM users
       WHERE LOWER(email) = ? OR username_normalized = ?
       LIMIT 1`,
      [user.email, user.usernameNormalized],
    );
    if (rows.length > 0) {
      const conflict = rows[0].email.toLowerCase() === user.email ? "email" : "username";
      throw new Error(`A user with this ${conflict} already exists. No changes were made.`);
    }
  }
}

async function createUsers(
  connection: mysql.Connection,
  users: readonly PreparedUser[],
): Promise<void> {
  await connection.beginTransaction();
  try {
    for (const user of users) {
      const passwordHash = await bcrypt.hash(user.password, 10);
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO users
          (email, name, username, username_normalized, password_hash, google_id,
           email_verified, avatar_url, is_admin, is_banned, is_premium, hide_activity)
         VALUES (?, ?, ?, ?, ?, NULL, TRUE, NULL, FALSE, FALSE, FALSE, FALSE)`,
        [user.email, user.username, user.username, user.usernameNormalized, passwordHash],
      );

      const userId = Number(result.insertId);
      const registrationIdentity = `server:registration:${userId}`;
      await connection.execute<ResultSetHeader>(
        `INSERT INTO analytics_events
          (event_name, visitor_id, session_id, dedupe_key, user_id, route, occurred_at)
         VALUES ('registration', ?, ?, ?, ?, '/api/auth/register', NOW())`,
        [
          registrationIdentity,
          registrationIdentity,
          `registration:${userId}`,
          userId,
        ],
      );
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function main(): Promise<void> {
  const mode = getMode(process.argv.slice(2));
  if (mode === "help") {
    printUsage();
    return;
  }

  const users = await collectUsers();
  const config = getMySQLConnectionConfig();
  const connection = await mysql.createConnection(config);

  try {
    await assertUsersAreNew(connection, users);
    console.log(`\nDatabase target: ${config.host}:${config.port}/${config.database}`);
    console.log(`Users in batch: ${users.length}`);
    for (const user of users) console.log(`  ${user.username} <${user.email}> (verified)`);
    console.log("Planned records: users + one registration analytics event per user.");
    console.log("No verification-token or session rows will be created.");

    if (mode === "dry-run") {
      console.log("\nDry run only; no database rows were changed. Use --apply to create these users.");
      return;
    }

    const confirmation = await askLine(
      `\nThis will write to ${config.database} on ${config.host}. Type CREATE USERS to continue: `,
    );
    if (confirmation !== "CREATE USERS") {
      console.log("Confirmation did not match. No database rows were changed.");
      return;
    }

    await createUsers(connection, users);
    console.log(`Created ${users.length} verified test user(s). They can now log in with the credentials entered above.`);
  } finally {
    await connection.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Test-user creation failed: ${message}`);
  process.exitCode = 1;
});
