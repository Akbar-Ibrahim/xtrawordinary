import type { Express, Response } from "express";
import { z } from "zod";
import {
  WORD_EXTENSION_EXPLORE_DEFAULT_PAGE_SIZE,
  WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH,
  WORD_EXTENSION_EXPLORE_MAX_PAGE_SIZE,
  WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH,
  WORD_EXTENSION_EXPLORE_MIN_ADDED_LETTERS,
} from "@shared/word-extension-explore";
import { InvalidExploreCursorError } from "../explore/shared-types";
import {
  WordExtensionExploreLetterDataMissingError,
  WordExtensionExploreWordNotFoundError,
} from "../explore/word-extension-explore-types";
import { withWordExtensionExploreSource } from "../explore/word-extension-explore-service";

const lettersToAddSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === "") return null;
    if (typeof value !== "string" || !/^\d+$/.test(value)) return Number.NaN;
    return Number(value);
  },
  z.number()
    .int()
    .positive()
    .refine(Number.isSafeInteger, "Enter a safe whole number.")
    .nullable(),
);

const searchSchema = z.object({
  word: z.string().trim()
    .min(WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH)
    .max(WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH)
    .regex(/^[A-Za-z]+$/)
    .transform((value) => value.toUpperCase()),
  lettersToAdd: lettersToAddSchema,
  limit: z.coerce.number().int().min(1).max(WORD_EXTENSION_EXPLORE_MAX_PAGE_SIZE)
    .default(WORD_EXTENSION_EXPLORE_DEFAULT_PAGE_SIZE),
  cursor: z.string().max(512).optional(),
});

function sendExploreError(res: Response, error: unknown) {
  if (error instanceof InvalidExploreCursorError) {
    return res.status(400).json({ message: error.message });
  }
  if (error instanceof WordExtensionExploreWordNotFoundError) {
    return res.status(404).json({
      message: `“${error.word}” was not found in the dictionary.`,
    });
  }
  if (error instanceof WordExtensionExploreLetterDataMissingError) {
    return res.status(503).json({
      message: `Letter-count data is unavailable for ${error.word}. Please check the letter_frequency data.`,
    });
  }
  if (error instanceof RangeError) {
    return res.status(400).json({ message: error.message });
  }
  console.error("[Explore:WordExtension] Failed to find extensions", error);
  return res.status(500).json({ message: "Could not find dictionary extensions for this word." });
}

export function registerWordExtensionExploreRoutes(app: Express): void {
  app.get("/api/explore/word-extension/matches", async (req, res) => {
    const parsed = searchSchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        message: `Enter a dictionary word using ${WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH}–${WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH} letters A–Z and, optionally, a positive whole number of added letters.`,
        errors: parsed.error.flatten(),
      });
    }

    try {
      const result = await withWordExtensionExploreSource((source) =>
        source.search(
          parsed.data.word,
          parsed.data.lettersToAdd,
          parsed.data.limit,
          parsed.data.cursor,
        ),
      );
      return res.json(result);
    } catch (error) {
      return sendExploreError(res, error);
    }
  });
}
