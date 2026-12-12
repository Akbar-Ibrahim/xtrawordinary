import type { Express } from "express";
import { storage } from "../storage";
import { requireAuth } from "../auth";
import { QUIZ_MASTER_GAME_SLUGS } from "@shared/schema";
import {
  getWordLengthConstraintError,
  getWordLengthConstraintMinimumLength,
  isWordLengthConstraintGameSlug,
} from "@shared/word-length-constraint";
import { checkLockedBalanceConfigAvailability } from "../games/letter-balance-availability";
import { isValidTimeLimitSeconds } from "@shared/time-limit";

const WORD_COUNT_QUIZ_GAMES = new Set([
  "letter-dodge",
  "letter-hunt",
  "letter-position",
  "letter-frequency",
  "letter-balance",
  "word-length",
]);

const QUIZ_TIME_LIMIT_FIELDS: Readonly<Record<string, "timeLimit" | "timeLimitSeconds">> = {
  "letter-dodge": "timeLimit",
  "letter-hunt": "timeLimit",
  "letter-position": "timeLimit",
  "letter-frequency": "timeLimit",
  "letter-balance": "timeLimit",
  "word-length": "timeLimit",
  "no-repeats": "timeLimit",
  "definition-match": "timeLimitSeconds",
};

async function getWordLengthQuizTargetError(params: unknown): Promise<string | null> {
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    return "Choose valid Word Length quiz settings";
  }

  const config = params as Record<string, unknown>;
  if (config.survival === true) return null;

  const length = Number(config.length);
  if (!Number.isInteger(length) || length < 3 || length > 12) {
    return "Choose a valid word length";
  }

  const startsWith = typeof config.startsWith === "string" ? config.startsWith.toUpperCase() : undefined;
  const endsWith = typeof config.endsWith === "string" ? config.endsWith.toUpperCase() : undefined;
  const contains = typeof config.contains === "string" ? config.contains.toUpperCase() : undefined;
  if (
    (startsWith !== undefined && !/^[A-Z]$/.test(startsWith))
    || (endsWith !== undefined && !/^[A-Z]$/.test(endsWith))
    || (contains !== undefined && !/^[A-Z]$/.test(contains))
  ) {
    return "Word filters must be single letters";
  }

  const availableCount = await storage.countWordLengthWords(length, startsWith, endsWith, contains);
  if (availableCount < 10) {
    return `Only ${availableCount} matching words are available; at least 10 are required`;
  }

  const target = config.wordCount === undefined ? 100 : config.wordCount;
  if (!Number.isSafeInteger(target) || (target as number) < 1) {
    return "Word target must be a positive whole number";
  }
  if ((target as number) > availableCount) {
    return `The target of ${target} words exceeds the ${availableCount} matching words available`;
  }

  return null;
}

function generateShareCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function isRequestBodyObject(req: any): boolean {
  const contentLength = Number(req.headers["content-length"]);
  const hasBody = contentLength > 0 || req.headers["transfer-encoding"] !== undefined;
  return hasBody
    && typeof req.body === "object"
    && req.body !== null
    && !Array.isArray(req.body);
}

export function registerQuizRoutes(app: Express): void {
  app.post("/api/quiz-sessions", requireAuth, async (req: any, res) => {
    try {
      if (!isRequestBodyObject(req)) {
        return res.status(400).json({ error: "Request body must be a JSON object" });
      }
      if (!req.user.isPremium) return res.status(403).json({ error: "Quiz Master requires a Premium account." });
      const { gameSlug, title, description, params, closesAt } = req.body;
      if (!gameSlug || !title) return res.status(400).json({ error: "gameSlug and title are required" });
      if (!QUIZ_MASTER_GAME_SLUGS.has(gameSlug)) return res.status(400).json({ error: "Game does not support Quiz Master" });

      let finalParams = params ?? {};
      const timeLimitField = QUIZ_TIME_LIMIT_FIELDS[gameSlug];
      if (
        timeLimitField
        && finalParams?.[timeLimitField] !== undefined
        && !isValidTimeLimitSeconds(finalParams[timeLimitField])
      ) {
        return res.status(400).json({ error: "Time limit must be a positive whole number of seconds" });
      }
      if (isWordLengthConstraintGameSlug(gameSlug)) {
        const constraintError = getWordLengthConstraintError(
          finalParams?.wordLengthConstraint,
          getWordLengthConstraintMinimumLength(gameSlug, finalParams?.position),
        );
        if (constraintError) return res.status(400).json({ error: constraintError });
      }
      if (
        WORD_COUNT_QUIZ_GAMES.has(gameSlug)
        && finalParams?.wordCount !== undefined
        && (!Number.isSafeInteger(finalParams.wordCount) || finalParams.wordCount < 1)
      ) {
        return res.status(400).json({ error: "Word target must be a positive whole number" });
      }
      if (gameSlug === "word-length") {
        const targetError = await getWordLengthQuizTargetError(finalParams);
        if (targetError) return res.status(400).json({ error: targetError });
      }
      if (gameSlug === "letter-balance" && finalParams?.category === "locked_balance") {
        const dictionary = await storage.getWordDictionary();
        if (checkLockedBalanceConfigAvailability(dictionary, finalParams) !== "available") {
          return res.status(400).json({ error: "No valid dictionary words match this Locked Balance setting" });
        }
      }
      if (gameSlug === "letter-position") {
        const letter = (typeof finalParams.letter === "string" ? finalParams.letter : "").toUpperCase().trim();
        const position = Number(finalParams.position);
        if (!letter || !/^[A-Z]$/.test(letter)) return res.status(400).json({ error: "letter must be a single A-Z character" });
        if (!position || position < 1 || position > 8) return res.status(400).json({ error: "position must be between 1 and 8" });
        const count = await storage.countLetterPositionWords(letter, position);
        if (count < 10) return res.status(400).json({ error: `Only ${count} words match — need at least 10. Choose a different letter or position.` });
        finalParams = { ...finalParams, letter, position, mode: 1 };
      }

      const shareCode = generateShareCode();
      const session = await storage.createQuizSession({
        creatorId: req.user.id,
        gameSlug,
        title: title.trim().slice(0, 200),
        description: typeof description === "string" && description.trim() ? description.trim().slice(0, 500) : null,
        shareCode,
        params: finalParams,
        closesAt: closesAt ?? null,
      });
      res.json(session);
    } catch {
      res.status(500).json({ error: "Failed to create quiz session" });
    }
  });

  app.post("/api/quiz-sessions/:code/duplicate", requireAuth, async (req: any, res) => {
    try {
      if (!isRequestBodyObject(req)) {
        return res.status(400).json({ error: "Request body must be a JSON object" });
      }
      if (!req.user.isPremium) return res.status(403).json({ error: "Quiz Master requires a Premium account." });
      const source = await storage.getQuizSessionByCode(req.params.code.toUpperCase());
      if (!source) return res.status(404).json({ error: "Quiz session not found" });
      if (source.creatorId !== req.user.id) {
        return res.status(403).json({ error: "Only the creator can reuse this quiz's settings" });
      }
      if (source.gameSlug === "word-length") {
        const targetError = await getWordLengthQuizTargetError(source.params);
        if (targetError) return res.status(400).json({ error: targetError });
      }
      if (source.gameSlug === "letter-position") {
        const sourceParams = source.params as Record<string, unknown> | undefined;
        const position = Number(sourceParams?.position);
        if (!Number.isSafeInteger(position) || position < 1 || position > 8) {
          return res.status(400).json({ error: "Letter Position quiz settings are invalid" });
        }
      }
      if (isWordLengthConstraintGameSlug(source.gameSlug)) {
        const sourceParams = source.params as Record<string, unknown> | undefined;
        const constraintError = getWordLengthConstraintError(
          sourceParams?.wordLengthConstraint,
          getWordLengthConstraintMinimumLength(source.gameSlug, sourceParams?.position),
        );
        if (constraintError) return res.status(400).json({ error: constraintError });
      }

      const title = typeof req.body.title === "string" ? req.body.title.trim().slice(0, 200) : "";
      if (!title) return res.status(400).json({ error: "A title is required" });
      if (
        req.body.description !== undefined
        && req.body.description !== null
        && typeof req.body.description !== "string"
      ) {
        return res.status(400).json({ error: "Description must be text" });
      }

      let closesAt: string | null = null;
      if (req.body.closesAt !== undefined && req.body.closesAt !== null && req.body.closesAt !== "") {
        if (typeof req.body.closesAt !== "string") {
          return res.status(400).json({ error: "Close date must be a valid date" });
        }
        const parsedClosesAt = new Date(req.body.closesAt);
        if (Number.isNaN(parsedClosesAt.getTime())) {
          return res.status(400).json({ error: "Close date must be a valid date" });
        }
        closesAt = parsedClosesAt.toISOString();
      }

      const duplicate = await storage.createQuizSession({
        creatorId: req.user.id,
        gameSlug: source.gameSlug,
        title,
        description: req.body.description === undefined
          ? source.description ?? null
          : typeof req.body.description === "string" && req.body.description.trim()
            ? req.body.description.trim().slice(0, 500)
            : null,
        shareCode: generateShareCode(),
        params: structuredClone(source.params ?? {}),
        closesAt,
      });
      res.json(duplicate);
    } catch {
      res.status(500).json({ error: "Failed to reuse quiz settings" });
    }
  });

  app.get("/api/quiz-sessions/my", requireAuth, async (req: any, res) => {
    try {
      const sessions = await storage.getQuizSessionsByCreator(req.user.id);
      const enriched = await Promise.all(
        sessions.map(async (s) => {
          const scores = await storage.getQuizSessionScores(s.id);
          return { ...s, playerCount: scores.length };
        })
      );
      res.json(enriched);
    } catch {
      res.status(500).json({ error: "Failed to fetch quiz sessions" });
    }
  });

  app.get("/api/users/:userId/quiz-sessions", async (req, res) => {
    try {
      const userId = parseInt(req.params.userId);
      if (isNaN(userId)) return res.status(400).json({ error: "Invalid user ID" });
      const sessions = await storage.getQuizSessionsByCreator(userId);
      const enriched = await Promise.all(
        sessions.map(async (s) => {
          const scores = await storage.getQuizSessionScores(s.id);
          return { ...s, playerCount: scores.length };
        })
      );
      res.json(enriched);
    } catch {
      res.status(500).json({ error: "Failed to fetch quiz sessions" });
    }
  });

  app.delete("/api/quiz-sessions/:code", requireAuth, async (req: any, res) => {
    try {
      const session = await storage.getQuizSessionByCode(req.params.code.toUpperCase());
      if (!session) return res.status(404).json({ error: "Quiz session not found" });
      if (session.creatorId !== req.user.id) return res.status(403).json({ error: "Only the creator can delete this session" });
      await storage.deleteQuizSession(session.id);
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: "Failed to delete quiz session" });
    }
  });

  app.patch("/api/quiz-sessions/:code", requireAuth, async (req: any, res) => {
    try {
      if (!isRequestBodyObject(req)) {
        return res.status(400).json({ error: "Request body must be a JSON object" });
      }
      const session = await storage.getQuizSessionByCode(req.params.code.toUpperCase());
      if (!session) return res.status(404).json({ error: "Quiz session not found" });
      if (session.creatorId !== req.user.id) return res.status(403).json({ error: "Only the creator can update this session" });
      const existingParams = session.params as Record<string, unknown> | null;
      if (session.gameSlug !== "letter-balance" || existingParams?.category !== "locked_balance") {
        return res.status(400).json({ error: "Only Locked Balance quiz rules can be updated here" });
      }

      const length = Number(req.body?.length);
      const consonantCount = Number(req.body?.consonantCount);
      if (
        !Number.isInteger(length) || length < 4 || length > 10 ||
        !Number.isInteger(consonantCount) || consonantCount < 1 || consonantCount >= length
      ) {
        return res.status(400).json({ error: "Choose a valid word length and consonant count" });
      }

      const params = { ...existingParams, level: length, consonantCount };
      const dictionary = await storage.getWordDictionary();
      if (checkLockedBalanceConfigAvailability(dictionary, params) !== "available") {
        return res.status(400).json({ error: "No valid dictionary words match this Locked Balance setting" });
      }

      await storage.updateQuizSessionParams(session.id, params);
      res.json({ ...session, params });
    } catch {
      res.status(500).json({ error: "Failed to update quiz rules" });
    }
  });

  app.get("/api/quiz-sessions/:code", async (req, res) => {
    try {
      const session = await storage.getQuizSessionByCode(req.params.code.toUpperCase());
      if (!session) return res.status(404).json({ error: "Quiz session not found" });
      const creator = session.creatorId ? await storage.getUserById(session.creatorId) : undefined;
      const enriched = {
        ...session,
        creatorName: creator?.name ?? session.creatorName,
        creatorAvatarUrl: creator?.avatarUrl ?? null,
        isClosed: !!(session.closesAt && new Date(session.closesAt) < new Date()),
      };
      res.json(enriched);
    } catch {
      res.status(500).json({ error: "Failed to fetch quiz session" });
    }
  });

  app.post("/api/quiz-sessions/:code/scores", requireAuth, async (req: any, res) => {
    try {
      if (!isRequestBodyObject(req)) {
        return res.status(400).json({ error: "Request body must be a JSON object" });
      }
      const session = await storage.getQuizSessionByCode(req.params.code.toUpperCase());
      if (!session) return res.status(404).json({ error: "Quiz session not found" });
      if (session.closesAt && new Date(session.closesAt) < new Date()) {
        return res.status(403).json({ error: "Quiz session is closed" });
      }
      const userId = req.user.id;
      const existing = await storage.getQuizSessionScore(session.id, userId);
      if (existing) return res.status(409).json({ error: "Already submitted", score: existing });
      const { score } = req.body;
      if (typeof score !== "number") return res.status(400).json({ error: "score is required" });
      const entry = await storage.addQuizSessionScore(session.id, userId, score);
      res.json(entry);
    } catch {
      res.status(500).json({ error: "Failed to submit score" });
    }
  });

  app.get("/api/quiz-sessions/:code/scores", async (req: any, res) => {
    try {
      const session = await storage.getQuizSessionByCode(req.params.code.toUpperCase());
      if (!session) return res.status(404).json({ error: "Quiz session not found" });
      const scores = await storage.getQuizSessionScores(session.id);
      const myScore = req.user ? scores.find((s: any) => s.userId === req.user.id) : undefined;
      res.json({ scores, myScore: myScore ?? null });
    } catch {
      res.status(500).json({ error: "Failed to fetch scores" });
    }
  });

  app.get("/api/quiz-sessions/:code/results", requireAuth, async (req: any, res) => {
    try {
      const session = await storage.getQuizSessionByCode(req.params.code.toUpperCase());
      if (!session) return res.status(404).json({ error: "Quiz session not found" });
      if (session.creatorId !== req.user.id) return res.status(403).json({ error: "Only the quiz creator can view results" });
      const [scores, creator] = await Promise.all([
        storage.getQuizSessionScores(session.id),
        session.creatorId ? storage.getUserById(session.creatorId) : Promise.resolve(undefined),
      ]);
      res.json({
        session: {
          ...session,
          creatorName: creator?.name ?? session.creatorName,
          creatorAvatarUrl: creator?.avatarUrl ?? null,
          isClosed: !!(session.closesAt && new Date(session.closesAt) < new Date()),
        },
        scores,
      });
    } catch {
      res.status(500).json({ error: "Failed to fetch results" });
    }
  });
}
