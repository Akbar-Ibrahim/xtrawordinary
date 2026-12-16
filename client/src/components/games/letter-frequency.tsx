import { useState, useEffect, useCallback, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { motion, AnimatePresence } from "framer-motion";
import { RotateCcw, Trophy, Zap, CheckCircle, XCircle, Timer, ArrowRight, Loader2, Hash, Flame, LogIn } from "lucide-react";
import { ShareResults } from "@/components/share-results";
import { useAuth } from "@/lib/auth-context";
import { AuthModal } from "@/components/auth-modal";
import { AnimatedNumber } from "@/components/animated-number";
import { StreakIndicator } from "@/components/streak-indicator";
import { apiRequest } from "@/lib/queryClient";
import type { WordValidationResponse } from "@shared/schema";
import { useSound } from "@/lib/sound-provider";
import { getCompletionMessageForRun, getCompletionMessage } from "@/lib/completion-messages";
import { CompletionMessageText } from "@/components/completion-message-text";
import { useGameResult, usePersonalBest } from "@/hooks/use-game-result";
import { useCustomFreshAnswers } from "@/hooks/use-custom-fresh-answers";
import { isFreshAnswerRunEligible } from "@/lib/custom-fresh-answers";
import { getBestWordsFoundForGame } from "@/lib/game-stats";
import { makeSeededRng } from "@/lib/seeded-rng";
import { TryAnotherGameButton } from "@/components/try-another-game-button";
import { WordExamplesPanel } from "@/components/word-examples-panel";
import { CustomFreshAnswerControls } from "./custom-fresh-answers-controls";
import { SurvivalSuggestion, SURVIVAL_SUGGESTION_WORD_THRESHOLD } from "./survival-suggestion";
import { PersonalBestPair } from "./personal-best-pair";
import {
  getLetterFrequencyLeaderboardSlug,
  LETTER_FREQUENCY_VARIANTS,
  type LetterFrequencyChallenge,
} from "@shared/letter-frequency";
import type { WordLengthConstraintDraft } from "@shared/word-length-constraint";
import { checkWordLengthConstraint } from "@shared/word-length-constraint";

const SURVIVAL_TIME_PER_WORD = 8;
const SURVIVAL_TIME_OPTIONS = [
  { label: "Easy",   seconds: 15 },
  { label: "Normal", seconds: 8  },
  { label: "Hard",   seconds: 5  },
] as const;

const LETTER_MAX_FREQUENCIES: Record<string, number> = {
  A: 5, B: 3, C: 4, D: 4, E: 5, F: 3, G: 4, H: 4, I: 5, J: 2, K: 3, L: 4, M: 4,
  N: 5, O: 5, P: 4, Q: 2, R: 4, S: 6, T: 5, U: 4, V: 3, W: 3, X: 2, Y: 3, Z: 2
};

const MULTI_LETTER_POOL = "ABCDEFGHILMNOPRSTUWY".split("");
const MULTI_TIER3_LETTERS = ["E", "A", "I", "O"]; // high-frequency vowels: can realistically appear 3× in a word
const MULTI_TIER2_LETTERS = ["C", "D", "L", "M", "N", "P", "R", "S", "T", "U"]; // common consonants/less-common vowels that regularly double

type Challenge = LetterFrequencyChallenge;

type FrequencyConstraint = {
  letter: string;
  count: number;
};

type MultiLetterConstraint = {
  letters: Array<{ letter: string; count: number }>;
};

const CHALLENGE_CONFIG: Record<Challenge, { name: string; description: string; minCount: number; maxCount: number; changesPerWord: boolean }> = {
  1: { name: "Challenge 1", description: "Find words with exactly 2 of a letter", minCount: 2, maxCount: 2, changesPerWord: false },
  2: { name: "Challenge 2", description: "Find words with exactly 3 of a letter", minCount: 3, maxCount: 3, changesPerWord: false },
  3: { name: "Challenge 3", description: "Find words with exactly 4 of a letter", minCount: 4, maxCount: 4, changesPerWord: false },
  4: { name: "Challenge 4", description: "Find words with 5+ of a letter", minCount: 5, maxCount: 6, changesPerWord: false },
  "random": { name: "Challenge Random", description: "Frequency changes after each word!", minCount: 2, maxCount: 5, changesPerWord: true },
  "multi": { name: "Multi-Letter", description: "Each letter has its own required count (1–3×)", minCount: 1, maxCount: 3, changesPerWord: false },
};

export function getLettersForCount(count: number): string[] {
  return Object.entries(LETTER_MAX_FREQUENCIES)
    .filter(([_, maxFreq]) => maxFreq >= count)
    .map(([letter]) => letter);
}

export const LETTER_FREQUENCY_CHALLENGE_COUNTS: Record<1 | 2 | 3 | 4, number> = {
  1: 2,
  2: 3,
  3: 4,
  4: 5,
};

function generateConstraint(challenge: Challenge, rng: () => number = Math.random, overrideLetter?: string): FrequencyConstraint {
  const config = CHALLENGE_CONFIG[challenge];
  const countRange = config.maxCount - config.minCount + 1;
  const count = Math.floor(rng() * countRange) + config.minCount;
  
  const validLetters = getLettersForCount(count);
  const upper = overrideLetter?.toUpperCase();
  const letter = (upper && validLetters.includes(upper)) ? upper : validLetters[Math.floor(rng() * validLetters.length)];
  
  return { letter, count };
}

function generateMultiLetterConstraint(rng: () => number = Math.random): MultiLetterConstraint {
  const letterCount = rng() < 0.45 ? 2 : 3;
  const used = new Set<string>();

  // Decide whether to include a ×3 or ×2 slot (at most one each)
  const hasThree = rng() < 0.18;
  const hasTwo = rng() < (hasThree ? 0.35 : 0.45);

  // Shuffle which slot gets the elevated count
  const counts = Array(letterCount).fill(1) as number[];
  const positions = Array.from({ length: letterCount }, (_, i) => i).sort(() => rng() - 0.5);
  let posIdx = 0;
  if (hasThree) counts[positions[posIdx++]] = 3;
  if (hasTwo && posIdx < letterCount) counts[positions[posIdx]] = 2;

  const letters = counts.map(count => {
    let effectiveCount = count;
    let pool: string[];
    if (count === 3) {
      pool = MULTI_TIER3_LETTERS.filter(l => !used.has(l));
      if (pool.length === 0) { effectiveCount = 2; pool = MULTI_TIER2_LETTERS.filter(l => !used.has(l)); }
    } else if (count === 2) {
      pool = MULTI_TIER2_LETTERS.filter(l => !used.has(l));
      if (pool.length === 0) { effectiveCount = 1; pool = MULTI_LETTER_POOL.filter(l => !used.has(l)); }
    } else {
      pool = MULTI_LETTER_POOL.filter(l => !used.has(l));
    }
    if (pool.length === 0) pool = MULTI_LETTER_POOL.filter(l => !used.has(l));
    const letter = pool.length > 0 ? pool[Math.floor(rng() * pool.length)] : "E";
    used.add(letter);
    return { letter, count: effectiveCount };
  });

  return { letters };
}

function resolveMultiConstraint(
  letterTemplate: string[],
  countTemplate: number[],
  rng: () => number
): MultiLetterConstraint {
  const pinned = letterTemplate.filter(l => l !== "any");
  const available = [...MULTI_LETTER_POOL].filter(l => !pinned.includes(l));
  const letters = letterTemplate
    .map((l, i) => {
      const count = countTemplate[i] ?? 2;
      if (l !== "any") return { letter: l, count };
      if (available.length === 0) return null;
      const idx = Math.floor(rng() * available.length);
      const picked = available.splice(idx, 1)[0];
      return { letter: picked, count };
    })
    .filter((e): e is { letter: string; count: number } => e !== null);
  return { letters };
}

function validateMultiLetterConstraint(word: string, constraint: MultiLetterConstraint): { valid: boolean; message: string } {
  const upperWord = word.toUpperCase();
  for (const { letter, count } of constraint.letters) {
    const occurrences = countLetterOccurrences(upperWord, letter);
    if (occurrences < count) {
      return {
        valid: false,
        message: `'${letter}' must appear at least ${count} time${count > 1 ? "s" : ""} (found ${occurrences})`,
      };
    }
  }
  return { valid: true, message: "" };
}

function countLetterOccurrences(word: string, letter: string): number {
  return word.toUpperCase().split("").filter(c => c === letter).length;
}

function validateConstraint(word: string, constraint: FrequencyConstraint): { valid: boolean; message: string } {
  const upperWord = word.toUpperCase();
  const occurrences = countLetterOccurrences(upperWord, constraint.letter);
  
  if (occurrences !== constraint.count) {
    return { valid: false, message: `Word must have exactly ${constraint.count} '${constraint.letter}'${constraint.count > 1 ? "s" : ""} (found ${occurrences})` };
  }
  return { valid: true, message: "" };
}

function getNextChallenge(current: Challenge): Challenge | null {
  if (current === 1) return 2;
  if (current === 2) return 3;
  if (current === 3) return 4;
  return null;
}

export function LetterFrequencyGame({ initialChallenge, initialLetter, initialLetters, initialLetterCounts, groupSeed, locked, quizMode, customPlay, initialSurvival, initialWordCount, initialTimeLimit, wordLengthConstraint, quizCode, onGameEnd, onPlayAgain, isUntimed }: { initialChallenge?: Challenge; initialLetter?: string; initialLetters?: string[]; initialLetterCounts?: number[]; groupSeed?: number; locked?: boolean; quizMode?: boolean; customPlay?: boolean; initialSurvival?: boolean; initialWordCount?: number | null; initialTimeLimit?: number; wordLengthConstraint?: WordLengthConstraintDraft; quizCode?: string; onGameEnd?: () => void; onPlayAgain?: () => void; isUntimed?: boolean } = {}) {
  const { playSound } = useSound();
  const [isSurvival, setIsSurvival] = useState(initialSurvival ?? false);
  const [survivalTime, setSurvivalTime] = useState(SURVIVAL_TIME_PER_WORD);
  const [challenge, setChallenge] = useState<Challenge>(initialChallenge ?? 1);
  const leaderboardSlug = getLetterFrequencyLeaderboardSlug(challenge, isSurvival);
  const canSuggestSurvival =
    !locked && groupSeed === undefined && !quizMode && !customPlay &&
    !isUntimed && !initialSurvival && initialChallenge === undefined &&
    initialWordCount === undefined && initialLetter === undefined &&
    initialLetters === undefined;
  const isOpenEndedClassic = canSuggestSurvival && !isSurvival;
  const { reportResult, resetRecorded } = useGameResult({
    slug: leaderboardSlug,
    survivalSuggestionSlug: isOpenEndedClassic ? leaderboardSlug : undefined,
    quizMode,
    isUntimed,
  });
  const personalBest = usePersonalBest(leaderboardSlug);
  const seedRngRef = useRef<(() => number) | undefined>(
    groupSeed !== undefined ? makeSeededRng(groupSeed) : undefined
  );
  const validateMutation = useMutation({
    mutationFn: async (word: string) => {
      const response = await apiRequest("POST", "/api/games/validate-word", {
        word,
        ...(quizCode && wordLengthConstraint
          ? { quizCode }
          : wordLengthConstraint
            ? { gameSlug: "letter-frequency", wordLengthConstraint }
            : {}),
      });
      return response.json() as Promise<WordValidationResponse>;
    },
  });

  const [gameStatus, setGameStatus] = useState<"menu" | "playing" | "won" | "lost">(() =>
    initialChallenge !== undefined ? "playing" : "menu"
  );
  const [completionMessage, setCompletionMessage] = useState("");
  const { user } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [constraint, setConstraint] = useState<FrequencyConstraint | null>(() => {
    if (initialChallenge === undefined || initialChallenge === "multi" || initialChallenge === "random") return null;
    return generateConstraint(initialChallenge, seedRngRef.current, initialLetter);
  });
  const [multiConstraint, setMultiConstraint] = useState<MultiLetterConstraint | null>(() => {
    if (initialChallenge !== "multi") return null;
    const rng = seedRngRef.current ?? Math.random;
    if (initialLetters && initialLetters.length > 0) {
      return resolveMultiConstraint(initialLetters, initialLetterCounts ?? [], rng);
    }
    return generateMultiLetterConstraint(rng);
  });
  const [userInput, setUserInput] = useState("");
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [wordsCompleted, setWordsCompleted] = useState(0);
  const wordsCompletedRef = useRef(0);
  wordsCompletedRef.current = wordsCompleted;
  const [timeLeft, setTimeLeft] = useState(120);
  const [timedOut, setTimedOut] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "correct" | "wrong" | "invalid"; message: string } | null>(null);
  const [usedWords, setUsedWords] = useState<Set<string>>(new Set());
  const freshAnswers = useCustomFreshAnswers({
    game: "letter-frequency",
    userId: user?.id,
    eligible: isFreshAnswerRunEligible({ customPlay: Boolean(customPlay), locked, groupSeed, quizMode, isUntimed }),
  });
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerGenerationRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const isSurvivalRef = useRef(initialSurvival ?? false);
  const initialLetterRef = useRef<string | undefined>(initialLetter);
  const initialLettersRef = useRef<string[] | undefined>(initialLetters);
  const initialLetterCountsRef = useRef<number[] | undefined>(initialLetterCounts);
  const wordExamplesRequest = challenge === "multi" && multiConstraint
    ? {
        game: "letter-frequency" as const,
        mode: "minimum" as const,
        constraints: multiConstraint.letters,
      }
    : constraint
      ? {
          game: "letter-frequency" as const,
          mode: "exact" as const,
          constraints: [constraint],
        }
      : undefined;

  const wordsPerChallenge = initialWordCount ?? 100;
  const timePerChallenge = initialTimeLimit ?? 600;

  const stopTimer = useCallback(() => {
    timerGenerationRef.current += 1;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback((survivalMode: boolean) => {
    stopTimer();
    const timerGeneration = timerGenerationRef.current;
    const initialTime = survivalMode ? survivalTime : timePerChallenge;
    setTimeLeft(initialTime);
    timerRef.current = setInterval(() => {
      if (timerGeneration !== timerGenerationRef.current) return;
      setTimeLeft((prev) => {
        if (timerGeneration !== timerGenerationRef.current) return prev;
        if (prev <= 1) {
          stopTimer();
          playSound("lose");
          setCompletionMessage(getCompletionMessageForRun({
            wordsCompleted: wordsCompletedRef.current,
            isWin: false,
            isOpenEndedClassic,
            isSurvival: isSurvivalRef.current,
            wordCountTarget: initialWordCount,
            quizMode,
            customPlay,
          }));
          setTimedOut(true);
          setGameStatus("lost");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [stopTimer, timePerChallenge, survivalTime, isOpenEndedClassic, initialWordCount, quizMode, customPlay]);

  const lastConstraintRef = useRef<FrequencyConstraint | null>(null);
  const lastMultiConstraintRef = useRef<MultiLetterConstraint | null>(null);

  const startGame = useCallback((c: Challenge, survival: boolean, overrideConstraint?: FrequencyConstraint, overrideMultiConstraint?: MultiLetterConstraint) => {
    resetRecorded();
    stopTimer();
    setTimedOut(false);
    isSurvivalRef.current = survival;
    setIsSurvival(survival);
    setChallenge(c);
    setScore(0);
    setStreak(0);
    setWordsCompleted(0);
    wordsCompletedRef.current = 0;
    setUsedWords(new Set());
    freshAnswers.resetCurrentRun();
    setUserInput("");
    setFeedback(null);
    if (c === "multi") {
      setConstraint(null);
      const rng = seedRngRef.current ?? Math.random;
      let mc: MultiLetterConstraint;
      if (overrideMultiConstraint) {
        mc = overrideMultiConstraint;
      } else if (initialLettersRef.current && initialLettersRef.current.length > 0) {
        mc = resolveMultiConstraint(initialLettersRef.current, initialLetterCountsRef.current ?? [], rng);
      } else {
        mc = generateMultiLetterConstraint(rng);
      }
      lastMultiConstraintRef.current = mc;
      setMultiConstraint(mc);
    } else {
      setMultiConstraint(null);
      const fc = overrideConstraint ?? generateConstraint(c, seedRngRef.current, initialLetterRef.current);
      lastConstraintRef.current = fc;
      setConstraint(fc);
    }
    setGameStatus("playing");
    if (!isUntimed) startTimer(survival);
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [startTimer, stopTimer, resetRecorded, isUntimed, freshAnswers.resetCurrentRun]);

  useEffect(() => {
    if (initialChallenge !== undefined) {
      if (!isUntimed) startTimer(initialSurvival ?? false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, []);

  const goToMenu = useCallback(() => {
    stopTimer();
    setGameStatus("menu");
  }, [stopTimer]);

  useEffect(() => {
    if (gameStatus === "won" || gameStatus === "lost") {
      const isCompetitive = !isSurvivalRef.current || survivalTime === SURVIVAL_TIME_PER_WORD;
      if (isCompetitive) {
        reportResult(score, gameStatus === "won", wordsCompleted);
      }
      onGameEnd?.();
    }
  }, [gameStatus, score, reportResult, wordsCompleted, survivalTime]);

  useEffect(() => {
    if (
      freshAnswers.isAvailable &&
      (gameStatus === "won" || gameStatus === "lost") &&
      freshAnswers.isEnabled
    ) {
      freshAnswers.appendCurrentRunAnswers();
    }
  }, [
    freshAnswers.isAvailable,
    gameStatus,
    freshAnswers.isEnabled,
    freshAnswers.appendCurrentRunAnswers,
  ]);

  useEffect(() => {
    return () => stopTimer();
  }, [stopTimer]);

  const checkAnswer = async () => {
    if (!userInput.trim()) return;
    if (challenge === "multi" ? !multiConstraint : !constraint) return;

    const upperWord = userInput.toUpperCase();

    if (freshAnswers.isBlocked(upperWord)) {
      playSound("wrong");
      setStreak(0);
      setFeedback({
        type: "invalid",
        message: "That answer is in your saved Fresh Answers list. Turn off Fresh Answers to use it.",
      });
      return;
    }

    if (usedWords.has(upperWord)) {
      playSound("wrong");
      setStreak(0);
      setFeedback({ type: "invalid", message: "Already used this word!" });
      setTimeout(() => setFeedback(null), 1500);
      return;
    }

    const lengthCheck = checkWordLengthConstraint(upperWord, wordLengthConstraint);
    if (!lengthCheck.valid) {
      playSound("wrong");
      setStreak(0);
      setFeedback({ type: "wrong", message: lengthCheck.message ?? "Word length does not match this game." });
      setTimeout(() => setFeedback(null), 1500);
      return;
    }

    const constraintCheck = challenge === "multi" && multiConstraint
      ? validateMultiLetterConstraint(upperWord, multiConstraint)
      : constraint
        ? validateConstraint(upperWord, constraint)
        : { valid: false, message: "No constraint" };
    
    if (!constraintCheck.valid) {
      playSound("wrong");
      setStreak(0);
        setFeedback({ type: "wrong", message: constraintCheck.message });
      setTimeout(() => setFeedback(null), 1500);
      return;
    }

    try {
      const result = await validateMutation.mutateAsync(upperWord);
      if (!result.valid) {
        playSound("wrong");
        setStreak(0);
          setFeedback({ type: "invalid", message: "Not a valid word!" });
        setTimeout(() => setFeedback(null), 1500);
        return;
      }

      playSound("correct");
      setStreak(prev => prev + 1);
        setFeedback({ type: "correct", message: "Correct!" });
      setUsedWords((prev) => new Set(Array.from(prev).concat(upperWord)));
      freshAnswers.recordAcceptedAnswer(upperWord);
      
      const countBonus = challenge === "multi" && multiConstraint
        ? multiConstraint.letters.reduce((sum, { count }) => sum + count, 0) * 15
        : constraint ? constraint.count * 20 : 0;
      setScore((prev) => prev + 100 + countBonus);
      
      const newWordsCompleted = wordsCompleted + 1;
      setWordsCompleted(newWordsCompleted);
      wordsCompletedRef.current = newWordsCompleted;

      if (initialWordCount !== null && !isOpenEndedClassic && newWordsCompleted >= wordsPerChallenge) {
        stopTimer();
        playSound("win");
        setCompletionMessage(getCompletionMessage(true));
        setGameStatus("won");
      } else {
        if (CHALLENGE_CONFIG[challenge].changesPerWord) {
          setConstraint(generateConstraint(challenge, seedRngRef.current, initialLetterRef.current));
        }
        if (challenge === "multi") {
          const rng = seedRngRef.current ?? Math.random;
          if (initialLettersRef.current && initialLettersRef.current.length > 0) {
            setMultiConstraint(resolveMultiConstraint(initialLettersRef.current, initialLetterCountsRef.current ?? [], rng));
          } else {
            setMultiConstraint(generateMultiLetterConstraint(rng));
          }
        }
        if (isSurvivalRef.current && !isUntimed) {
          startTimer(true);
        }
      }

      setUserInput("");
      inputRef.current?.focus();
      setTimeout(() => {
        setFeedback(null);
        inputRef.current?.focus();
      }, 500);
    } catch {
      playSound("wrong");
      setFeedback({ type: "invalid", message: "Error validating word" });
      setTimeout(() => setFeedback(null), 1500);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !validateMutation.isPending) {
      checkAnswer();
    }
  };

  const formatTime = (seconds: number) => {
    if (isSurvivalRef.current) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="space-y-6">
      <AnimatePresence mode="wait">
        {gameStatus === "menu" ? (
          <motion.div
            key="menu"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
          >
            <Card>
              <CardContent className="p-6 space-y-6">
                <div className="text-center space-y-2">
                  <Hash className="h-12 w-12 mx-auto text-primary" />
                  <h3 className="text-2xl font-bold">Choose Your Challenge</h3>
                  <p className="text-muted-foreground">
                    Select a challenge to start playing
                  </p>
                  {isUntimed ? (
                    <Badge variant="outline" className="gap-1 text-blue-600 border-blue-400 text-xs self-center mt-2" data-testid="badge-untimed-menu">
                      ∞ Untimed Mode — no timer pressure!
                    </Badge>
                  ) : !groupSeed && (
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <Button
                        variant={!isSurvival ? "default" : "outline"}
                        size="sm"
                        onClick={() => setIsSurvival(false)}
                        className="gap-1.5"
                        data-testid="button-mode-classic"
                      >
                        <Timer className="h-3.5 w-3.5" />
                        Classic
                      </Button>
                      <Button
                        variant={isSurvival ? "default" : "outline"}
                        size="sm"
                        onClick={() => setIsSurvival(true)}
                        className="gap-1.5"
                        data-testid="button-mode-survival"
                      >
                        <Flame className="h-3.5 w-3.5" />
                        {isSurvival ? `Survival (${survivalTime}s/word)` : "Survival"}
                      </Button>
                    </div>
                  )}
                  {isSurvival && !isUntimed && (
                    <>
                      <div className="flex items-center justify-center gap-2 pt-1">
                        {SURVIVAL_TIME_OPTIONS.map(opt => (
                          <Button
                            key={opt.seconds}
                            variant={survivalTime === opt.seconds ? "default" : "outline"}
                            size="sm"
                            onClick={() => setSurvivalTime(opt.seconds)}
                            data-testid={`button-survival-time-${opt.label.toLowerCase()}`}
                          >
                            {opt.label} ({opt.seconds}s)
                          </Button>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {survivalTime}s per word — timer resets on each correct answer!
                      </p>
                    </>
                  )}
                  {canSuggestSurvival && !isSurvival &&
                    getBestWordsFoundForGame("letter-frequency") >= SURVIVAL_SUGGESTION_WORD_THRESHOLD && (
                      <SurvivalSuggestion
                        placement="replay"
                        onTrySurvival={() => setIsSurvival(true)}
                      />
                    )}
                </div>

                <div className="grid gap-3">
                  {([1, 2, 3, 4, "random", "multi"] as Challenge[]).map((c) => (
                    <Card
                      key={c}
                      className="cursor-pointer hover-elevate"
                      onClick={() => startGame(c, isSurvival)}
                      data-testid={`button-challenge-${c}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-center gap-4 w-full">
                          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-muted">
                            {c === "random" ? (
                              <Zap className="h-5 w-5 text-muted-foreground" />
                            ) : c === "multi" ? (
                              <Hash className="h-5 w-5 text-muted-foreground" />
                            ) : (
                              <span className="font-bold text-muted-foreground">{c}</span>
                            )}
                          </div>
                          <div className="text-left">
                            <div className="font-semibold" data-testid={`text-challenge-name-${c}`}>{CHALLENGE_CONFIG[c].name}</div>
                            <div className="text-sm text-muted-foreground">
                              {CHALLENGE_CONFIG[c].description}
                            </div>
                            <PersonalBestPair
                              classicSlug={getLetterFrequencyLeaderboardSlug(c)}
                              survivalSlug={getLetterFrequencyLeaderboardSlug(c, true)}
                              testId={`personal-bests-letter-frequency-${c}`}
                            />
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : gameStatus === "playing" ? (
          <motion.div
            key="playing"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-8">
                <div className="flex items-center gap-2 text-muted-foreground">
                  {isUntimed ? (
                    <Badge variant="outline" className="gap-1 text-blue-600 border-blue-400 text-xs" data-testid="badge-untimed">
                      ∞ Untimed
                    </Badge>
                  ) : (
                    <>
                      <Timer className={`h-4 w-4 ${timeLeft <= (isSurvivalRef.current ? 3 : 10) ? "text-destructive animate-pulse" : ""}`} />
                      <span
                        className={`font-mono font-bold text-lg ${timeLeft <= (isSurvivalRef.current ? 3 : 10) ? "text-destructive animate-pulse" : ""}`}
                        role="timer"
                        aria-label={`Time remaining: ${formatTime(timeLeft)}`}
                        data-testid="badge-timer"
                      >
                        {formatTime(timeLeft)}
                      </span>
                    </>
                  )}
                  {isSurvival && (
                    <Badge variant="outline" className="gap-1 text-destructive border-destructive/50 text-xs py-0" data-testid="badge-survival">
                      <Flame className="h-3 w-3" />
                      Survival
                    </Badge>
                  )}
                </div>
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">Score</p>
                  <div className="flex items-center justify-center gap-1.5">
                    <AnimatedNumber value={score} className="text-2xl font-bold text-primary" data-testid="text-score" />
                    <StreakIndicator streak={streak} className="justify-center" />
                  </div>
                </div>
              </div>
              <Card>
                <CardContent className="p-6 space-y-6">
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <Badge variant="secondary" data-testid="badge-challenge">
                      {CHALLENGE_CONFIG[challenge].name}
                    </Badge>
                    {isSurvival && (
                      <Badge variant="outline" className="gap-1 text-destructive border-destructive/50" data-testid="badge-survival-card">
                        <Flame className="h-3 w-3" />
                        Survival
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center justify-center gap-2.5 py-1.5 border-t border-b border-border/50" data-testid="word-count-strip">
                    <motion.span
                      key={wordsCompleted}
                      initial={{ scale: 1.4 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.3 }}
                      className="text-2xl font-bold tabular-nums leading-none text-primary"
                      data-testid="text-live-word-count"
                    >
                      {wordsCompleted}
                    </motion.span>
                    <span className="text-sm text-muted-foreground leading-none">
                      {isSurvival || isOpenEndedClassic || initialWordCount === null
                        ? `word${wordsCompleted !== 1 ? "s" : ""}`
                        : `/ ${wordsPerChallenge} words`}
                    </span>
                    <span className="text-muted-foreground/40 leading-none">·</span>
                    <span className="text-sm text-muted-foreground leading-none">
                      PB: <span className="font-semibold text-foreground">{personalBest > 0 ? personalBest : "—"}</span>
                    </span>
                  </div>
                  <CustomFreshAnswerControls
                    game="Letter Frequency"
                    gameSlug="letter-frequency"
                    isCustomPlay={Boolean(customPlay)}
                    answerCount={freshAnswers.currentRunAnswers.size}
                    snapshot={freshAnswers.snapshot}
                    isAvailable={freshAnswers.isAvailable}
                    isEnabled={freshAnswers.isEnabled}
                    optedOutForCurrentRun={freshAnswers.optedOutForCurrentRun}
                    storageError={freshAnswers.storageError}
                    pendingAppendCount={freshAnswers.pendingAppendCount}
                    onRetryAppend={freshAnswers.retryPendingAppend}
                    onEnabledChange={freshAnswers.setEnabled}
                    onEnable={freshAnswers.optInWithCurrentRunAnswers}
                  />

                  {!isSurvival && !isOpenEndedClassic && initialWordCount !== null && (
                    <Progress value={(wordsCompleted / wordsPerChallenge) * 100} data-testid="progress-bar" />
                  )}

                <div className="text-center space-y-4">
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">
                      {challenge === "multi" ? "Find a word satisfying all letter requirements" : "Find a word with"}
                    </p>
                    {challenge === "multi" && multiConstraint ? (
                      <div className="flex items-center justify-center gap-3 flex-wrap">
                        {multiConstraint.letters.map(({ letter, count }, idx) => (
                          <div key={idx} className="flex flex-col items-center gap-0.5">
                            <Badge variant="default" className="text-2xl px-4 py-2" data-testid={`badge-constraint-${idx}`}>
                              {letter}
                            </Badge>
                            <span className="text-xs font-medium text-muted-foreground">×{count} or more</span>
                          </div>
                        ))}
                      </div>
                    ) : constraint && (
                      <div className="flex items-center justify-center gap-2">
                        <Badge variant="default" className="text-2xl px-4 py-2" data-testid="badge-constraint">
                          {constraint.count}× {constraint.letter}
                        </Badge>
                      </div>
                    )}
                  </div>
                  
                  {CHALLENGE_CONFIG[challenge].changesPerWord && (
                    <Badge variant="outline" className="text-xs">
                      Constraint changes after each word!
                    </Badge>
                  )}
                  {isSurvival && (
                    <p className="text-xs text-muted-foreground">Correct answer resets the {survivalTime}s timer!</p>
                  )}
                </div>

                <div className="max-w-sm mx-auto space-y-4">
                  <div className="relative">
                    <Input
                      ref={inputRef}
                      value={userInput}
                      onChange={(e) => setUserInput(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())}
                      onKeyDown={handleKeyDown}
                      placeholder="Enter a word..."
                      aria-label="Enter your word"
                      className={`text-center text-lg font-semibold tracking-wider uppercase ${
                        feedback?.type === "correct"
                          ? "border-accent bg-accent/10"
                          : feedback?.type === "wrong" || feedback?.type === "invalid"
                          ? "border-destructive bg-destructive/10"
                          : ""
                      }`}
                      data-testid="input-word"
                    />
                    {feedback && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="absolute right-3 top-1/2 -translate-y-1/2"
                      >
                        {feedback.type === "correct" ? (
                          <CheckCircle className="h-5 w-5 text-accent" />
                        ) : (
                          <XCircle className="h-5 w-5 text-destructive" />
                        )}
                      </motion.div>
                    )}
                  </div>

                  <div aria-live="polite" className="min-h-[1.5rem] flex items-center justify-center">
                    {feedback && feedback.type !== "correct" && (
                      <motion.p
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="text-center text-sm text-destructive"
                        data-testid="text-feedback"
                      >
                        {feedback.message}
                      </motion.p>
                    )}
                  </div>

                  <Button
                    onClick={checkAnswer}
                    disabled={!userInput.trim() || validateMutation.isPending}
                    className="w-full"
                    data-testid="button-submit"
                  >
                    {validateMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Submit"
                    )}
                  </Button>
                </div>

                  {!locked && (
                    <div className="flex items-center justify-center gap-3 pt-2 border-t border-border/40">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={goToMenu}
                        data-testid="button-menu"
                      >
                        Menu
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          stopTimer();
                          setCompletionMessage(getCompletionMessageForRun({
                            wordsCompleted: wordsCompletedRef.current,
                            isWin: false,
                            isOpenEndedClassic,
                            isSurvival: isSurvivalRef.current,
                            wordCountTarget: initialWordCount,
                            quizMode,
                            customPlay,
                          }));
                          setGameStatus("lost");
                        }}
                        data-testid="button-end-game"
                      >
                        End Game
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </motion.div>
        ) : gameStatus === "won" ? (
          <motion.div
            key="won"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <Card className="border-accent">
              <CardContent className="p-6 text-center space-y-4">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", bounce: 0.5 }}
                >
                  <Trophy className="h-16 w-16 mx-auto text-accent" />
                </motion.div>
                <h3 className="text-2xl font-bold">Frequency Master!</h3>
                {isSurvival && (
                  <Badge variant="secondary" className="gap-1.5">
                    <Flame className="h-3 w-3" />
                    Survival Mode
                  </Badge>
                )}
                <p className="text-muted-foreground">
                  You completed {CHALLENGE_CONFIG[challenge].name}!
                </p>
                <p className="text-sm italic text-muted-foreground mt-2" data-testid="text-completion-message"><CompletionMessageText message={completionMessage} /></p>
                <div className="space-y-1">
                  <div className="text-3xl font-bold text-primary"><AnimatedNumber value={score} /> points</div>
                  {personalBest > 0 && (
                    <p className="text-sm text-muted-foreground" data-testid="text-personal-best">
                      Personal Best: {personalBest} pts
                    </p>
                  )}
                </div>
                <ShareResults
                  gameName="Letter Frequency"
                  gameSlug={isSurvival ? "letter-frequency-survival" : "letter-frequency"}
                  score={score}
                  wordsCompleted={wordsCompleted}
                  challengeName={CHALLENGE_CONFIG[challenge].name}
                  isWin={true}
                  customPlay={customPlay}
                />
                {wordExamplesRequest && (
                  <WordExamplesPanel
                    game="letter-frequency"
                    letters={[]}
                    databaseRequest={wordExamplesRequest}
                  />
                )}
                {usedWords.size > 0 && (
                  <div className="text-left">
                    <p className="text-sm font-medium text-muted-foreground mb-2">Words used ({usedWords.size}):</p>
                    <div className="flex flex-wrap gap-1.5 justify-center max-h-48 overflow-y-auto">
                      {Array.from(usedWords).map((word) => (
                        <Badge key={word} variant="secondary" className="text-sm">{word}</Badge>
                      ))}
                    </div>
                  </div>
                )}
                <CustomFreshAnswerControls
                  game="Letter Frequency"
                  gameSlug="letter-frequency"
                  isCustomPlay={Boolean(customPlay)}
                  answerCount={freshAnswers.currentRunAnswers.size}
                  snapshot={freshAnswers.snapshot}
                  isAvailable={freshAnswers.isAvailable}
                  isEnabled={freshAnswers.isEnabled}
                  optedOutForCurrentRun={freshAnswers.optedOutForCurrentRun}
                  storageError={freshAnswers.storageError}
                  pendingAppendCount={freshAnswers.pendingAppendCount}
                  onRetryAppend={freshAnswers.retryPendingAppend}
                  allowOptIn
                  onEnabledChange={freshAnswers.setEnabled}
                  onEnable={freshAnswers.optInWithCurrentRunAnswers}
                />
                {!user && (
                  <div className="text-sm text-muted-foreground border rounded-lg p-3 flex items-center gap-2">
                    <LogIn className="h-4 w-4 shrink-0" />
                    <span>
                      <button className="underline font-medium" onClick={() => setAuthOpen(true)} data-testid="button-sign-in-cta">Sign in</button>{" "}
                      to save your score to the leaderboard!
                    </span>
                  </div>
                )}
                {customPlay && (
                  <div className="flex justify-center">
                    <Button onClick={() => onPlayAgain?.()} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0" data-testid="button-play-again">
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Play Again
                    </Button>
                  </div>
                )}
                {!locked && !customPlay && (
                  <>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button onClick={() => startGame(challenge, isSurvival, lastConstraintRef.current ?? undefined, lastMultiConstraintRef.current ?? undefined)} className="bg-sky-500 hover:bg-sky-600 text-white border-0" data-testid="button-replay">
                        <RotateCcw className="h-4 w-4 mr-2" />
                        Replay
                      </Button>
                      <Button onClick={() => startGame(challenge, isSurvival)} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0" data-testid="button-play-again">
                        Play Again
                      </Button>
                      <Button onClick={goToMenu} className="bg-amber-500 hover:bg-amber-600 text-white border-0" data-testid="button-main-menu">
                        Main Menu
                      </Button>
                      <TryAnotherGameButton currentSlug="letter-frequency" />
                    </div>
                    {getNextChallenge(challenge) && (
                      <div className="flex justify-center">
                        <Button onClick={() => startGame(getNextChallenge(challenge)!, isSurvival)} variant="outline" className="gap-2" data-testid="button-next-challenge">
                          Next Challenge
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            key="lost"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <Card className="border-destructive">
              <CardContent className="p-6 text-center space-y-4">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", bounce: 0.5 }}
                >
                  <XCircle className="h-16 w-16 mx-auto text-destructive" />
                </motion.div>
                {timedOut ? (
                  <h3 className="text-2xl font-bold" data-testid="heading-times-up">Time's Up!</h3>
                ) : (
                  <h3 className="text-2xl font-bold">Game Over</h3>
                )}
                {isSurvival && (
                  <Badge variant="secondary" className="gap-1.5">
                    <Flame className="h-3 w-3" />
                    Survival Mode
                  </Badge>
                )}
                <p className="text-muted-foreground">
                  You found {wordsCompleted} words
                </p>
                <p className="text-sm italic text-muted-foreground mt-2" data-testid="text-completion-message"><CompletionMessageText message={completionMessage} /></p>
                {canSuggestSurvival && !isSurvival && (
                  wordsCompleted >= SURVIVAL_SUGGESTION_WORD_THRESHOLD ? (
                    <SurvivalSuggestion
                      placement="completion"
                      onTrySurvival={() => startGame(challenge, true)}
                    />
                  ) : getBestWordsFoundForGame("letter-frequency") >= SURVIVAL_SUGGESTION_WORD_THRESHOLD ? (
                    <SurvivalSuggestion
                      placement="replay"
                      onTrySurvival={() => startGame(challenge, true)}
                    />
                  ) : null
                )}
                <div className="space-y-1">
                  <div className="text-3xl font-bold text-primary"><AnimatedNumber value={score} /> points</div>
                  {personalBest > 0 && (
                    <p className="text-sm text-muted-foreground" data-testid="text-personal-best">
                      Personal Best: {personalBest} pts
                    </p>
                  )}
                </div>
                <ShareResults
                  gameName="Letter Frequency"
                  gameSlug={isSurvival ? "letter-frequency-survival" : "letter-frequency"}
                  score={score}
                  wordsCompleted={wordsCompleted}
                  challengeName={CHALLENGE_CONFIG[challenge].name}
                  isWin={false}
                  customPlay={customPlay}
                />
                {wordExamplesRequest && (
                  <WordExamplesPanel
                    game="letter-frequency"
                    letters={[]}
                    databaseRequest={wordExamplesRequest}
                  />
                )}
                {usedWords.size > 0 && (
                  <div className="text-left">
                    <p className="text-sm font-medium text-muted-foreground mb-2">Words used ({usedWords.size}):</p>
                    <div className="flex flex-wrap gap-1.5 justify-center max-h-48 overflow-y-auto">
                      {Array.from(usedWords).map((word) => (
                        <Badge key={word} variant="secondary" className="text-sm">{word}</Badge>
                      ))}
                    </div>
                  </div>
                )}
                <CustomFreshAnswerControls
                  game="Letter Frequency"
                  gameSlug="letter-frequency"
                  isCustomPlay={Boolean(customPlay)}
                  answerCount={freshAnswers.currentRunAnswers.size}
                  snapshot={freshAnswers.snapshot}
                  isAvailable={freshAnswers.isAvailable}
                  isEnabled={freshAnswers.isEnabled}
                  optedOutForCurrentRun={freshAnswers.optedOutForCurrentRun}
                  storageError={freshAnswers.storageError}
                  pendingAppendCount={freshAnswers.pendingAppendCount}
                  onRetryAppend={freshAnswers.retryPendingAppend}
                  allowOptIn
                  onEnabledChange={freshAnswers.setEnabled}
                  onEnable={freshAnswers.optInWithCurrentRunAnswers}
                />
                {!user && (
                  <div className="text-sm text-muted-foreground border rounded-lg p-3 flex items-center gap-2">
                    <LogIn className="h-4 w-4 shrink-0" />
                    <span>
                      <button className="underline font-medium" onClick={() => setAuthOpen(true)} data-testid="button-sign-in-cta">Sign in</button>{" "}
                      to save your score to the leaderboard!
                    </span>
                  </div>
                )}
                {customPlay && (
                  <div className="flex justify-center">
                    <Button onClick={() => onPlayAgain?.()} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0" data-testid="button-play-again">
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Play Again
                    </Button>
                  </div>
                )}
                {!locked && !customPlay && (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button onClick={() => startGame(challenge, isSurvival, lastConstraintRef.current ?? undefined, lastMultiConstraintRef.current ?? undefined)} className="bg-sky-500 hover:bg-sky-600 text-white border-0" data-testid="button-replay">
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Replay
                    </Button>
                    <Button onClick={() => startGame(challenge, isSurvival)} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0" data-testid="button-play-again">
                      Play Again
                    </Button>
                    <Button onClick={goToMenu} className="bg-amber-500 hover:bg-amber-600 text-white border-0" data-testid="button-main-menu">
                      Main Menu
                    </Button>
                    <TryAnotherGameButton currentSlug="letter-frequency" />
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
}
