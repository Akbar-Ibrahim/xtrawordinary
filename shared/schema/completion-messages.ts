import { z } from "zod";

export const COMPLETION_MESSAGE_PERFORMANCE_TIERS = [
  "under-20",
  "20-49",
  "50-69",
  "70-100",
  "over-100",
] as const;

export const COMPLETION_MESSAGE_OUTCOMES = ["win", "loss"] as const;

export const completionMessagePerformanceTierSchema = z.enum(COMPLETION_MESSAGE_PERFORMANCE_TIERS);
export const completionMessageOutcomeSchema = z.enum(COMPLETION_MESSAGE_OUTCOMES);

export const completionMessageInputSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  performanceTier: completionMessagePerformanceTierSchema.nullable().optional(),
  outcome: completionMessageOutcomeSchema.nullable().optional(),
}).refine(
  (value) => value.performanceTier != null || value.outcome != null,
  { message: "Choose a performance tier, a win/loss pool, or both" },
);

export const completionMessageUpdateSchema = z.object({
  message: z.string().trim().min(1).max(1000).optional(),
  performanceTier: completionMessagePerformanceTierSchema.nullable().optional(),
  outcome: completionMessageOutcomeSchema.nullable().optional(),
  isActive: z.boolean().optional(),
}).refine(
  (value) =>
    value.message !== undefined ||
    value.performanceTier !== undefined ||
    value.outcome !== undefined ||
    value.isActive !== undefined,
  { message: "Provide at least one field to update" },
);

export type CompletionMessagePerformanceTier = typeof COMPLETION_MESSAGE_PERFORMANCE_TIERS[number];
export type CompletionMessageOutcome = typeof COMPLETION_MESSAGE_OUTCOMES[number];
export type CompletionMessageInput = z.infer<typeof completionMessageInputSchema>;
export type CompletionMessageUpdate = z.infer<typeof completionMessageUpdateSchema>;
export type CompletionMessageCategoryFilter = {
  performanceTier?: CompletionMessagePerformanceTier;
  outcome?: CompletionMessageOutcome;
  isActive?: boolean;
};

export type CompletionMessage = {
  id: number;
  message: string;
  performanceTier: CompletionMessagePerformanceTier | null;
  outcome: CompletionMessageOutcome | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CompletionMessagePage = {
  items: CompletionMessage[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};
