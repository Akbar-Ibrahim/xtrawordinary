import type { Express, Request } from "express";
import {
  COMPLETION_MESSAGE_OUTCOMES,
  COMPLETION_MESSAGE_PERFORMANCE_TIERS,
  completionMessageInputSchema,
  completionMessageOutcomeSchema,
  completionMessagePerformanceTierSchema,
  completionMessageUpdateSchema,
} from "@shared/schema";
import { storage } from "../storage";
import { requireAdmin } from "../auth";

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

function parsePositiveInteger(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseMessageFilter(query: Request["query"]) {
  let performanceTier: (typeof COMPLETION_MESSAGE_PERFORMANCE_TIERS)[number] | undefined;
  let outcome: (typeof COMPLETION_MESSAGE_OUTCOMES)[number] | undefined;

  if (query.performanceTier !== undefined) {
    if (typeof query.performanceTier !== "string") return null;
    const parsed = completionMessagePerformanceTierSchema.safeParse(query.performanceTier);
    if (!parsed.success) return null;
    performanceTier = parsed.data;
  }
  if (query.outcome !== undefined) {
    if (typeof query.outcome !== "string") return null;
    const parsed = completionMessageOutcomeSchema.safeParse(query.outcome);
    if (!parsed.success) return null;
    outcome = parsed.data;
  }
  if (performanceTier === undefined && outcome === undefined) return null;
  return { performanceTier, outcome };
}

export function registerCompletionMessageRoutes(app: Express): void {
  app.get("/api/completion-messages/random", async (req, res) => {
    const filter = parseMessageFilter(req.query);
    if (!filter || (filter.performanceTier && filter.outcome)) {
      return res.status(400).json({ error: "Provide one valid performanceTier or outcome" });
    }
    try {
      const message = await storage.getRandomCompletionMessage(filter);
      res.setHeader("Cache-Control", "no-store");
      return res.json({ message });
    } catch {
      return res.status(503).json({ error: "Completion messages are temporarily unavailable" });
    }
  });

  app.get("/api/admin/completion-messages", requireAdmin, async (req, res) => {
    const categoryFilter = parseMessageFilter(req.query);
    if (!categoryFilter) {
      return res.status(400).json({ error: "Provide a valid performanceTier or outcome filter" });
    }
    const page = parsePositiveInteger(req.query.page, 1);
    const pageSize = parsePositiveInteger(req.query.pageSize, DEFAULT_PAGE_SIZE);
    if (!page || !pageSize || pageSize > MAX_PAGE_SIZE) {
      return res.status(400).json({ error: "Invalid pagination values" });
    }
    if (req.query.includeInactive !== undefined && req.query.includeInactive !== "true" && req.query.includeInactive !== "false") {
      return res.status(400).json({ error: "includeInactive must be true or false" });
    }
    const includeInactive = req.query.includeInactive === "true";
    const offset = (page - 1) * pageSize;
    if (!Number.isSafeInteger(offset)) {
      return res.status(400).json({ error: "Invalid pagination values" });
    }

    try {
      const result = await storage.getCompletionMessagesPage(
        {
          ...categoryFilter,
          ...(includeInactive ? {} : { isActive: true }),
        },
        offset,
        pageSize,
      );
      return res.json({
        ...result,
        page,
        pageSize,
        totalPages: Math.ceil(result.total / pageSize),
      });
    } catch {
      return res.status(500).json({ error: "Failed to load completion messages" });
    }
  });

  app.post("/api/admin/completion-messages", requireAdmin, async (req, res) => {
    const parsed = completionMessageInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid completion message" });
    }
    try {
      const created = await storage.createCompletionMessage(parsed.data);
      return res.status(201).json(created);
    } catch {
      return res.status(500).json({ error: "Failed to add completion message" });
    }
  });

  app.patch("/api/admin/completion-messages/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid completion message ID" });
    }
    const parsed = completionMessageUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid completion message update" });
    }
    try {
      const current = await storage.getCompletionMessageById(id);
      if (!current) return res.status(404).json({ error: "Completion message not found" });

      const merged = completionMessageInputSchema.safeParse({
        message: parsed.data.message ?? current.message,
        performanceTier: parsed.data.performanceTier === undefined
          ? current.performanceTier
          : parsed.data.performanceTier,
        outcome: parsed.data.outcome === undefined
          ? current.outcome
          : parsed.data.outcome,
      });
      if (!merged.success) {
        return res.status(400).json({ error: merged.error.issues[0]?.message ?? "A message must remain in at least one category" });
      }

      const updated = await storage.updateCompletionMessage(id, parsed.data);
      if (!updated) return res.status(404).json({ error: "Completion message not found" });
      return res.json(updated);
    } catch {
      return res.status(500).json({ error: "Failed to update completion message" });
    }
  });

  app.delete("/api/admin/completion-messages/:id", requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid completion message ID" });
    }
    try {
      const current = await storage.getCompletionMessageById(id);
      if (!current) return res.status(404).json({ error: "Completion message not found" });
      const updated = await storage.updateCompletionMessage(id, { isActive: false });
      if (!updated) return res.status(404).json({ error: "Completion message not found" });
      return res.json(updated);
    } catch {
      return res.status(500).json({ error: "Failed to remove completion message" });
    }
  });
}
