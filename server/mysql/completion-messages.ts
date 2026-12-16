import { and, asc, count, eq, isNotNull, sql } from "drizzle-orm";
import type {
  CompletionMessage,
  CompletionMessageCategoryFilter,
  CompletionMessageInput,
  CompletionMessageUpdate,
} from "@shared/schema";
import * as schema from "../db-schema";
import type { PageResult } from "../storage";

function toCompletionMessage(row: typeof schema.completionMessages.$inferSelect): CompletionMessage {
  return {
    id: row.id,
    message: row.message,
    performanceTier: row.performanceTier,
    outcome: row.outcome,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildFilter(
  filter: CompletionMessageCategoryFilter,
) {
  const conditions = [];
  if (filter.isActive !== undefined) {
    conditions.push(eq(schema.completionMessages.isActive, filter.isActive));
  }
  if (filter.performanceTier) {
    conditions.push(eq(schema.completionMessages.performanceTier, filter.performanceTier));
  }
  if (filter.outcome) {
    conditions.push(eq(schema.completionMessages.outcome, filter.outcome));
  }
  return and(...conditions);
}

export async function getCompletionMessagesPage(
  db: any,
  filter: CompletionMessageCategoryFilter,
  offset: number,
  limit: number,
): Promise<PageResult<CompletionMessage>> {
  const where = buildFilter(filter);
  const [countRows, rows] = await Promise.all([
    db.select({ total: count() }).from(schema.completionMessages).where(where),
    db.select()
      .from(schema.completionMessages)
      .where(where)
      .orderBy(asc(schema.completionMessages.id))
      .limit(limit)
      .offset(offset),
  ]);
  return {
    items: rows.map(toCompletionMessage),
    total: Number(countRows[0]?.total ?? 0),
  };
}

export async function getRandomCompletionMessage(
  db: any,
  filter: CompletionMessageCategoryFilter,
): Promise<string | null> {
  const rows = await db.select({ message: schema.completionMessages.message })
    .from(schema.completionMessages)
    .where(buildFilter({ ...filter, isActive: true }))
    .orderBy(sql`RAND()`)
    .limit(1);
  return rows[0]?.message ?? null;
}

export async function getCompletionMessageById(
  db: any,
  id: number,
): Promise<CompletionMessage | undefined> {
  const rows = await db.select()
    .from(schema.completionMessages)
    .where(eq(schema.completionMessages.id, id))
    .limit(1);
  return rows[0] ? toCompletionMessage(rows[0]) : undefined;
}

export async function createCompletionMessage(
  db: any,
  data: CompletionMessageInput,
): Promise<CompletionMessage> {
  const result = await db.insert(schema.completionMessages).values({
    message: data.message.trim(),
    performanceTier: data.performanceTier ?? null,
    outcome: data.outcome ?? null,
  });
  const rows = await db.select()
    .from(schema.completionMessages)
    .where(eq(schema.completionMessages.id, result[0].insertId))
    .limit(1);
  if (!rows[0]) throw new Error("Completion message was not returned after insert");
  return toCompletionMessage(rows[0]);
}

export async function updateCompletionMessage(
  db: any,
  id: number,
  updates: CompletionMessageUpdate,
): Promise<CompletionMessage | undefined> {
  await db.update(schema.completionMessages)
    .set({
      ...updates,
      message: updates.message?.trim(),
      updatedAt: new Date(),
    })
    .where(eq(schema.completionMessages.id, id));
  const rows = await db.select()
    .from(schema.completionMessages)
    .where(eq(schema.completionMessages.id, id))
    .limit(1);
  return rows[0] ? toCompletionMessage(rows[0]) : undefined;
}

export async function seedStaticCompletionMessagesIfIncomplete(db: any, rows: readonly {
  sourceKey: string;
  message: string;
  performanceTier: CompletionMessage["performanceTier"];
  outcome: CompletionMessage["outcome"];
}[]): Promise<boolean> {
  if (rows.length === 0) return false;
  const existing = await db.select({ sourceKey: schema.completionMessages.sourceKey })
    .from(schema.completionMessages)
    .where(isNotNull(schema.completionMessages.sourceKey));
  const existingKeys = new Set(
    existing.flatMap((row: { sourceKey: string | null }) => row.sourceKey ? [row.sourceKey] : []),
  );
  const missingRows = rows.filter((row) => !existingKeys.has(row.sourceKey));
  if (missingRows.length === 0) return false;
  await db.insert(schema.completionMessages)
    .values(missingRows.map((row) => ({
      sourceKey: row.sourceKey,
      message: row.message,
      performanceTier: row.performanceTier,
      outcome: row.outcome,
    })))
    .onDuplicateKeyUpdate({
      set: { sourceKey: sql`source_key` },
    });
  return true;
}
