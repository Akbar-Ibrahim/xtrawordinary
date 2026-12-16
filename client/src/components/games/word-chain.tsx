import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { motion, AnimatePresence } from "framer-motion";
import { RotateCcw, Trophy, Zap, CheckCircle, XCircle, Timer, ArrowRight, Loader2, Link, Flame, LogIn } from "lucide-react";
import { ShareResults } from "@/components/share-results";
import { useAuth } from "@/lib/auth-context";
import { AuthModal } from "@/components/auth-modal";
import { AnimatedNumber } from "@/components/animated-number";
import { StreakIndicator } from "@/components/streak-indicator";
import { apiRequest } from "@/lib/queryClient";
import type { WordValidationResponse } from "@shared/schema";
import { useSound } from "@/lib/sound-provider";
import { getCompletionMessage } from "@/lib/completion-messages";
import { CompletionMessageText } from "@/components/completion-message-text";
import { useGameResult, usePersonalBest } from "@/hooks/use-game-result";
import { TryAnotherGameButton } from "@/components/try-another-game-button";
import { useGameSession } from "@/hooks/use-game-session";
const SURVIVAL_TIME_PER_WORD = 10;
const SURVIVAL_TIME_OPTIONS = [
  { label: "Easy",   seconds: 20 },
  { label: "Normal", seconds: 10 },
  { label: "Hard",   seconds: 6  },
] as const;

type Variation = 1 | 2;
type Level = 1 | 2;

export function WordChainGame({ initialChallenge = {} as { variation?: Variation; level?: Level }, locked, groupSeed, isUntimed, wordTarget }: { initialChallenge?: { variation?: Variation; level?: Level }; locked?: boolean; groupSeed?: number; isUntimed?: boolean; wordTarget?: number } = {}) {
  const [, navigate] = useLocation();
  const { playSound } = useSound();
  const [survivalTime, setSurvivalTime] = useState(SURVIVAL_TIME_PER_WORD);
  const { reportResult, resetRecorded } = useGameResult({
    slug: "word-chain-survival",
    isUntimed,
  });
  const personalBest = usePersonalBest("word-chain-survival");

  const validateMutation = useMutation({
    mutationFn: async (word: string) => {
      const response = await apiRequest("POST", "/api/games/validate-word", { word });
      return response.json() as Promise<WordValidationResponse>;
    },
  });

  const startWordMutation = useMutation({
    mutationFn: async ({ variation, level, seed }: { variation: number; level: number; seed?: number }) => {
      const response = await apiRequest("POST", "/api/games/word-chain/start", { variation, level, ...(seed !== undefined ? { seed } : {}) });
      return response.json() as Promise<{ word: string | null }>;
    },
  });

  const computerWordMutation = useMutation({
    mutationFn: async ({ playerWord, variation, level, usedWords }: { playerWord: string; variation: number; level: number; usedWords: string[] }) => {
      const response = await apiRequest("POST", "/api/games/word-chain/computer-word", { playerWord, variation, level, usedWords });
      return response.json() as Promise<{ word: string | null }>;
    },
  });

  const [variation, setVariation] = useState<Variation>(1);
  const [level, setLevel] = useState<Level>(1);
  const [currentWord, setCurrentWord] = useState<string>("");
  const [userInput, setUserInput] = useState("");
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [wordsCompleted, setWordsCompleted] = useState(0);
  const [timeLeft, setTimeLeft] = useState(SURVIVAL_TIME_PER_WORD);
  const [timedOut, setTimedOut] = useState(false);
  const [gameStatus, setGameStatus] = useState<"menu" | "playing" | "won" | "lost" | "levelComplete">("menu");
  const [feedback, setFeedback] = useState<{ type: "correct" | "wrong" | "invalid"; message: string } | null>(null);
  const [usedWords, setUsedWords] = useState<Set<string>>(new Set());
  const [chainHistory, setChainHistory] = useState<{ word: string; isPlayer: boolean }[]>([]);
  const [completionMessage, setCompletionMessage] = useState("");
  const { user } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);

  const wordsPerLevel = wordTarget ?? 100;
  
  const [timerRunning, setTimerRunning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerGenerationRef = useRef(0);
  const {
    sessionId,
    startSession,
    endSession,
    invalidateSession,
    isCurrentSession,
    isSessionActive,
  } = useGameSession();

  const getConstraint = useCallback(() => {
    if (!currentWord) return null;
    return { startsWith: currentWord[currentWord.length - 1] };
  }, [currentWord]);

  const validateUserWord = useCallback((word: string): { valid: boolean; message: string } => {
    const upperWord = word.toUpperCase();
    const constraint = getConstraint();
    
    if (!constraint) return { valid: false, message: "No active word" };
    
    if (!upperWord.startsWith(constraint.startsWith!)) {
      return { valid: false, message: `Word must start with '${constraint.startsWith}'` };
    }
    
    if (level === 2 && upperWord.length !== currentWord.length) {
      return { valid: false, message: `Word must be ${currentWord.length} letters long` };
    }
    
    return { valid: true, message: "" };
  }, [getConstraint, level, currentWord]);

  useEffect(() => {
    if (!timerRunning || gameStatus !== "playing") return;
    if (timeLeft <= 0 || !isSessionActive(sessionId)) return;
    const timerGeneration = timerGenerationRef.current;
    
    const timeoutId = setTimeout(() => {
      if (!isSessionActive(sessionId) || timerGeneration !== timerGenerationRef.current) return;
      if (timeLeft <= 1) {
        endSession(sessionId);
        setTimerRunning(false);
        playSound("lose");
        setCompletionMessage(getCompletionMessage(false));
        setTimedOut(true);
        setGameStatus("lost");
        setTimeLeft(0);
        return;
      }
      setTimeLeft(timeLeft - 1);
    }, 1000);
    
    return () => clearTimeout(timeoutId);
  }, [timerRunning, timeLeft, gameStatus, sessionId, isSessionActive, endSession]);

  useEffect(() => {
    if (gameStatus === "won" || gameStatus === "lost") {
      const isCompetitive = survivalTime === SURVIVAL_TIME_PER_WORD;
      if (isCompetitive) {
        reportResult(score, gameStatus === "won", wordsCompleted);
      }
    }
  }, [gameStatus, score, reportResult, wordsCompleted, survivalTime]);

  const startTimer = useCallback((activeSession: number) => {
    timerGenerationRef.current += 1;
    setTimerRunning(false);
    setTimeLeft(survivalTime);
    requestAnimationFrame(() => {
      if (isSessionActive(activeSession)) setTimerRunning(true);
    });
  }, [survivalTime, isSessionActive]);

  const stopTimer = useCallback(() => {
    timerGenerationRef.current += 1;
    setTimerRunning(false);
  }, []);

  const resetTimer = useCallback((activeSession: number) => {
    timerGenerationRef.current += 1;
    setTimerRunning(false);
    setTimeLeft(survivalTime);
    requestAnimationFrame(() => {
      if (isSessionActive(activeSession)) setTimerRunning(true);
    });
  }, [survivalTime, isSessionActive]);

  const startGame = useCallback(async (v: Variation, l: Level, seed?: number) => {
    const activeSession = startSession();
    resetRecorded();
    stopTimer();
    setTimedOut(false);

    setVariation(v);
    setLevel(l);
    setScore(0);
    setStreak(0);
    setWordsCompleted(0);
    setUsedWords(new Set());
    setChainHistory([]);
    setUserInput("");
    setFeedback(null);
    setTimeLeft(survivalTime);
    
    try {
      const result = await startWordMutation.mutateAsync({ variation: v, level: l, seed });
      if (!isSessionActive(activeSession)) return;
      if (!result.word) {
        endSession(activeSession);
        playSound("wrong");
        setFeedback({ type: "invalid", message: "Could not start game" });
        return;
      }
      
      setCurrentWord(result.word);
      setUsedWords(new Set([result.word]));
      setChainHistory([{ word: result.word, isPlayer: false }]);
      setGameStatus("playing");
      
      if (!isUntimed) startTimer(activeSession);
      setTimeout(() => {
        if (isSessionActive(activeSession)) inputRef.current?.focus();
      }, 100);
    } catch {
      if (!isCurrentSession(activeSession)) return;
      endSession(activeSession);
      playSound("wrong");
      setFeedback({ type: "invalid", message: "Error starting game" });
    }
  }, [startWordMutation, stopTimer, startTimer, resetRecorded, survivalTime, startSession, endSession, isSessionActive, isCurrentSession]);

  useEffect(() => {
    if (groupSeed !== undefined) {
      startGame(1, 1, groupSeed);
    } else if (initialChallenge.variation && initialChallenge.level) {
      startGame(initialChallenge.variation, initialChallenge.level);
    }
  }, []);

  const startNextLevel = useCallback(() => {
    if (level === 1) {
      startGame(variation, 2);
    }
  }, [level, variation, startGame]);

  const checkAnswer = async () => {
    if (!userInput.trim() || !isSessionActive(sessionId)) return;
    const activeSession = sessionId;

    const upperWord = userInput.toUpperCase();

    if (usedWords.has(upperWord)) {
      playSound("wrong");
      setStreak(0);
      setFeedback({ type: "invalid", message: "Already used this word!" });
      setTimeout(() => {
        if (isSessionActive(activeSession)) setFeedback(null);
      }, 1500);
      inputRef.current?.focus();
      return;
    }

    const constraintCheck = validateUserWord(upperWord);
    if (!constraintCheck.valid) {
      playSound("wrong");
      setStreak(0);
      setFeedback({ type: "wrong", message: constraintCheck.message });
      setTimeout(() => {
        if (isSessionActive(activeSession)) setFeedback(null);
      }, 1500);
      inputRef.current?.focus();
      return;
    }

    try {
      const result = await validateMutation.mutateAsync(upperWord);
      if (!isSessionActive(activeSession)) return;
      if (!result.valid) {
        playSound("wrong");
        setStreak(0);
        setFeedback({ type: "invalid", message: "Not a valid word!" });
        setTimeout(() => {
          if (isSessionActive(activeSession)) setFeedback(null);
        }, 1500);
        inputRef.current?.focus();
        return;
      }

      stopTimer();
      
      playSound("correct");
      setStreak(prev => prev + 1);
      setFeedback({ type: "correct", message: "Correct!" });
      const newUsedWordsArray = Array.from(usedWords).concat(upperWord);
      const newUsedWords = new Set(newUsedWordsArray);
      setUsedWords(newUsedWords);
      setChainHistory(prev => [...prev, { word: upperWord, isPlayer: true }]);
      setScore((prev) => prev + 50 + level * 25);
      const newWordsCompleted = wordsCompleted + 1;
      setWordsCompleted(newWordsCompleted);
      setUserInput("");
      inputRef.current?.focus();

      setTimeout(async () => {
        if (!isSessionActive(activeSession)) return;
        setFeedback(null);
        
        if (newWordsCompleted >= wordsPerLevel) {
          if (level >= 2) {
            endSession(activeSession);
            playSound("win");
            setCompletionMessage(getCompletionMessage(true));
            setGameStatus("won");
          } else {
            endSession(activeSession);
            playSound("correct");
            setGameStatus("levelComplete");
          }
          return;
        }

        try {
          const computerResult = await computerWordMutation.mutateAsync({
            playerWord: upperWord,
            variation,
            level,
            usedWords: newUsedWordsArray
          });
          if (!isSessionActive(activeSession)) return;
          
          if (!computerResult.word) {
            endSession(activeSession);
            playSound("win");
            setCompletionMessage(getCompletionMessage(true));
            setGameStatus("won");
            return;
          }
          
          setCurrentWord(computerResult.word);
          setUsedWords(prev => new Set(Array.from(prev).concat(computerResult.word!)));
          setChainHistory(prev => [...prev, { word: computerResult.word!, isPlayer: false }]);
          if (!isUntimed) resetTimer(activeSession);
        } catch {
          if (!isSessionActive(activeSession)) return;
          endSession(activeSession);
          setCompletionMessage("The computer's next word could not be loaded. This round ended without a winner.");
          setGameStatus("lost");
        }
      }, 500);
    } catch {
      if (!isSessionActive(activeSession)) return;
      playSound("wrong");
      setFeedback({ type: "invalid", message: "Error validating word" });
      setTimeout(() => {
        if (isSessionActive(activeSession)) setFeedback(null);
      }, 1500);
    }
  };

  const endGame = () => {
    if (!endSession(sessionId)) return;
    stopTimer();
    setCompletionMessage(getCompletionMessage(false));
    setGameStatus("lost");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      checkAnswer();
    }
  };

  const timerPercent = (timeLeft / survivalTime) * 100;

  if (gameStatus === "menu" && groupSeed !== undefined) {
    return (
      <Card>
        <CardContent className="p-12 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  if (gameStatus === "menu") {
    return (
      <Card>
        <CardContent className="p-6 space-y-6">
          <div className="text-center space-y-2">
            <Link className="h-12 w-12 mx-auto text-primary" />
            <h3 className="text-xl font-bold">Choose Your Challenge</h3>
            <p className="text-muted-foreground text-sm">
              Select a level to start the word chain!
            </p>
            {isUntimed ? (
              <Badge variant="outline" className="gap-1 text-blue-600 border-blue-400 text-xs self-center mt-2" data-testid="badge-untimed-menu">
                ∞ Untimed Mode — no timer pressure!
              </Badge>
            ) : (
              <>
                <div className="flex items-center justify-center gap-2 pt-2">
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
                <p className="text-xs text-muted-foreground">{survivalTime}s per word — timer resets on each correct answer!</p>
              </>
            )}
          </div>
          
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Start your word with the <strong>last letter</strong> of the previous word
            </p>
            <div className="flex gap-3">
              <Button onClick={() => startGame(1, 1)} className="flex-1 h-auto py-3" data-testid="button-level-1">
                <div className="text-center">
                  <div className="font-semibold">Level 1</div>
                  <div className="text-xs opacity-75 mt-0.5">Last letter only</div>
                </div>
              </Button>
              <Button onClick={() => startGame(1, 2)} variant="secondary" className="flex-1 h-auto py-3" data-testid="button-level-2">
                <div className="text-center">
                  <div className="font-semibold">Level 2</div>
                  <div className="text-xs opacity-75 mt-0.5">+ Match word length</div>
                </div>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-center gap-8">
        <div className="flex items-center gap-2 text-muted-foreground">
          {isUntimed ? (
            <Badge variant="outline" className="gap-1 text-blue-600 border-blue-400 text-xs" data-testid="badge-untimed">
              ∞ Untimed
            </Badge>
          ) : (
            <>
              <Timer className={`h-4 w-4 ${timeLeft <= 3 ? "text-destructive animate-pulse" : ""}`} />
              <span
                className={`font-mono font-bold text-lg ${timeLeft <= 3 ? "text-destructive animate-pulse" : ""}`}
                data-testid="badge-timer"
                role="timer"
                aria-label={`Time remaining: ${timeLeft} seconds`}
              >
                {timeLeft}s
              </span>
              <Badge variant="outline" className="gap-1 text-destructive border-destructive/50 text-xs" data-testid="badge-survival">
                <Flame className="h-3 w-3" />
                Survival
              </Badge>
            </>
          )}
        </div>
        <div className="text-center">
          <p className="text-xs text-muted-foreground">Score</p>
          <div className="flex items-center justify-center gap-1.5">
            <AnimatedNumber value={score} className="text-2xl font-bold text-primary" data-testid="badge-score" />
            <StreakIndicator streak={streak} />
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {gameStatus === "playing" ? (
          <motion.div
            key="game"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Card>
              <CardContent className="p-6 space-y-6">
                <div className="text-center space-y-2">
                  <Badge variant="secondary" className="text-xs">
                    Level {level}{level === 2 && " · Match Length"}
                  </Badge>
                  <p className="text-sm text-muted-foreground">
                    Start with '{currentWord[currentWord.length - 1]}'
                    {level === 2 && ` · ${currentWord.length} letters`}
                  </p>
                  {!isUntimed && <p className="text-xs text-muted-foreground">Correct answer resets the {survivalTime}s timer!</p>}
                </div>

                <motion.div
                  key={currentWord}
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="flex justify-center"
                >
                  <div className="flex gap-1">
                    {currentWord.split("").map((letter, idx) => (
                      <div
                        key={idx}
                        className={`w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center text-lg font-bold rounded-lg ${
                          idx === currentWord.length - 1
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        }`}
                      >
                        {letter}
                      </div>
                    ))}
                  </div>
                </motion.div>

                {!isUntimed && <Progress value={timerPercent} className="h-2" />}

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
                    word{wordsCompleted !== 1 ? "s" : ""} chained
                  </span>
                  <span className="text-muted-foreground/40 leading-none">·</span>
                  <span className="text-sm text-muted-foreground leading-none">
                    PB: <span className="font-semibold text-foreground">{personalBest > 0 ? personalBest : "—"}</span>
                  </span>
                </div>

                <div className="max-w-sm mx-auto space-y-4">
                  <div className="relative">
                    <Input
                      value={userInput}
                      onChange={(e) => setUserInput(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())}
                      onKeyDown={handleKeyDown}
                      placeholder="Enter your word..."
                      aria-label="Enter your word"
                      className={`text-center text-lg font-semibold tracking-wider uppercase ${
                        feedback?.type === "correct"
                          ? "border-accent bg-accent/10"
                          : feedback?.type === "wrong" || feedback?.type === "invalid"
                          ? "border-destructive bg-destructive/10"
                          : ""
                      }`}
                      autoFocus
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

                <div className="flex flex-wrap gap-1 justify-center max-h-20 overflow-y-auto">
                  {chainHistory.slice(-10).map((item, idx) => (
                    <Badge 
                      key={idx} 
                      variant={item.isPlayer ? "default" : "outline"} 
                      className="text-xs"
                    >
                      {item.word}
                    </Badge>
                  ))}
                </div>
                {!locked && (
                  <div className="flex items-center justify-center gap-3 pt-2 border-t border-border/40">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        invalidateSession();
                        stopTimer();
                        setGameStatus("menu");
                      }}
                      data-testid="button-menu"
                    >
                      Menu
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={endGame}
                      data-testid="button-end-game"
                    >
                      End Game
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        ) : gameStatus === "levelComplete" ? (
          <motion.div
            key="levelComplete"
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
                  <CheckCircle className="h-16 w-16 mx-auto text-accent" />
                </motion.div>
                <h3 className="text-2xl font-bold">Level 1 Complete!</h3>
                <p className="text-muted-foreground">
                  Get ready for the next challenge!
                </p>
                <div className="bg-muted/50 rounded-lg p-4 text-left">
                  <p className="font-medium mb-2">Level 2 Rules:</p>
                  <p className="text-sm text-muted-foreground">
                    Same as before, but now your word must also match the length of our word!
                  </p>
                </div>
                <Button onClick={startNextLevel} className="gap-2" data-testid="button-next-level">
                  Start Level 2
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            key="result"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <Card className={gameStatus === "won" ? "border-accent" : "border-destructive"}>
              <CardContent className="p-6 text-center space-y-4">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", bounce: 0.5 }}
                >
                  {gameStatus === "won" ? (
                    <Trophy className="h-16 w-16 mx-auto text-accent" />
                  ) : (
                    <XCircle className="h-16 w-16 mx-auto text-destructive" />
                  )}
                </motion.div>
                <h3 className="text-2xl font-bold" data-testid={gameStatus === "lost" ? (timedOut ? "heading-times-up" : "heading-game-over") : undefined}>
                  {gameStatus === "won" ? "Chain Master!" : timedOut ? "Time's Up!" : "Game Over"}
                </h3>
                <Badge variant="secondary" className="gap-1.5">
                  <Flame className="h-3 w-3" />
                  Survival Mode
                </Badge>
                <p className="text-muted-foreground">
                  {gameStatus === "won"
                    ? "You completed the word chain!"
                    : `You chained ${wordsCompleted} words`}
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
                  gameName="Word Chain"
                  gameSlug="word-chain-survival"
                  score={score}
                  wordsCompleted={wordsCompleted}
                  isWin={gameStatus === "won"}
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
                {!locked && (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button onClick={() => startGame(variation, level)} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0" data-testid="button-play-again">
                      Play Again
                    </Button>
                    <Button onClick={() => { invalidateSession(); setGameStatus("menu"); }} className="bg-amber-500 hover:bg-amber-600 text-white border-0" data-testid="button-main-menu">
                      Main Menu
                    </Button>
                    <TryAnotherGameButton currentSlug="word-chain" />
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
