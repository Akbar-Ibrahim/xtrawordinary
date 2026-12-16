/**
 * Seeds the static completion-message bank into the MySQL table.
 *
 * Usage:
 *   npm run db:seed:completion-messages
 *   npm run db:seed:completion-messages -- --apply
 *
 * The default is a read-only preview. Existing rows with matching source keys
 * are never overwritten, so edits and soft-removals remain intact.
 * Configure DB_URL, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD in .env first.
 */

import "dotenv/config";
import { drizzle } from "drizzle-orm/mysql2";
import { isNotNull } from "drizzle-orm";
import mysql from "mysql2/promise";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { STATIC_COMPLETION_MESSAGE_SEED } from "./client/src/lib/completion-messages";
import * as schema from "./server/db-schema";
import { seedStaticCompletionMessagesIfIncomplete } from "./server/mysql/completion-messages";
import { getMySQLConnectionConfig } from "./server/mysql-config";

function countByCategory(
  rows: typeof STATIC_COMPLETION_MESSAGE_SEED,
): Array<{ category: string; count: number }> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const category = row.performanceTier
      ? `Tier: ${row.performanceTier}`
      : `Outcome: ${row.outcome}`;
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts.entries()].map(([category, count]) => ({ category, count }));
}

async function main(): Promise<void> {
  const unexpectedArgs = process.argv.slice(2).filter((arg) => arg !== "--apply");
  if (unexpectedArgs.length > 0) {
    throw new Error(`Unknown argument: ${unexpectedArgs[0]}. Supported option: --apply`);
  }
  const apply = process.argv.includes("--apply");
  const connection = await mysql.createConnection(getMySQLConnectionConfig());
  const db = drizzle(connection, { schema, mode: "default" });

  try {
    let existingRows: Array<{ sourceKey: string | null }>;
    try {
      existingRows = await db
        .select({ sourceKey: schema.completionMessages.sourceKey })
        .from(schema.completionMessages)
        .where(isNotNull(schema.completionMessages.sourceKey));
    } catch {
      throw new Error("Could not read completion_messages. Run npm run db:push first.");
    }

    const existingKeys = new Set(
      existingRows.flatMap((row) => row.sourceKey ? [row.sourceKey] : []),
    );
    const missingRows = STATIC_COMPLETION_MESSAGE_SEED.filter(
      (row) => !existingKeys.has(row.sourceKey),
    );

    console.log(`Static completion messages: ${STATIC_COMPLETION_MESSAGE_SEED.length}`);
    console.log(`Already seeded: ${existingKeys.size}`);
    console.log(`Missing seed rows: ${missingRows.length}`);
    for (const item of countByCategory(missingRows)) {
      console.log(`  ${item.category}: ${item.count}`);
    }

    if (!apply) {
      console.log("Preview only; no database rows were changed. Add --apply to seed missing rows.");
      return;
    }
    if (missingRows.length === 0) {
      console.log("The static completion-message bank is already seeded.");
      return;
    }

    await seedStaticCompletionMessagesIfIncomplete(db, STATIC_COMPLETION_MESSAGE_SEED);
    const finalRows = await db
      .select({ sourceKey: schema.completionMessages.sourceKey })
      .from(schema.completionMessages)
      .where(isNotNull(schema.completionMessages.sourceKey));
    const finalKeys = new Set(finalRows.flatMap((row) => row.sourceKey ? [row.sourceKey] : []));
    const remaining = STATIC_COMPLETION_MESSAGE_SEED.filter((row) => !finalKeys.has(row.sourceKey));
    if (remaining.length > 0) {
      throw new Error(`Seeding finished with ${remaining.length} static rows still missing.`);
    }
    console.log(`Seeded ${missingRows.length} missing completion messages. Existing rows were left unchanged.`);
  } finally {
    await connection.end();
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error("[Completion-message seed failed]", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
