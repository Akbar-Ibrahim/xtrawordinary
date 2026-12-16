import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { motion, AnimatePresence } from "framer-motion";
import { RotateCcw, Trophy, XCircle, Heart, Loader2, Eye, Send, LogIn, Lightbulb } from "lucide-react";
import { ShareResults } from "@/components/share-results";
import { useAuth } from "@/lib/auth-context";
import { AuthModal } from "@/components/auth-modal";
import { AnimatedNumber } from "@/components/animated-number";
import { StreakIndicator } from "@/components/streak-indicator";
import type { ProgressiveRevealWord } from "@shared/schema";
import { useSound } from "@/lib/sound-provider";
import { getCompletionMessage } from "@/lib/completion-messages";
import { CompletionMessageText } from "@/components/completion-message-text";
import { useGameResult, usePersonalBest } from "@/hooks/use-game-result";
import { usePuzzleHistory } from "@/hooks/use-puzzle-history";
import { TryAnotherGameButton } from "@/components/try-another-game-button";
import { useLocation } from "wouter";

const BASE_POINTS = 200;
const REVEAL_COST = 30;
const ZERO_FLIP_BONUS = 50;

export function ProgressiveRevealGame({ groupSeed, locked, quizMode, customWords, livesCount }: { groupSeed?: number; locked?: boolean; quizMode?: boolean; customWords?: ProgressiveRevealWord[]; livesCount?: number } = {}) {
  const { playSound } = useSound();
  const [, navigate] = useLocation();
  const { reportResult, resetRecorded } = useGameResult({ slug: "progressive-reveal", quizMode });
  const personalBest = usePersonalBest("progressive-reveal");
  const { markSeen, filterUnseen } = usePuzzleHistory("progressive-reveal");
  const seeded = groupSeed !== undefined;
  const hasCustomWords = customWords && customWords.length > 0;

  const { data: fetchedWords = [], isLoading, error } = useQuery<ProgressiveRevealWord[]>({
    queryKey: seeded
      ? ["/api/games/progressive-reveal/words", groupSeed]
      : ["/api/games/progressive-reveal/words"],
    queryFn: async () => {
      const url = seeded
        ? `/api/games/progressive-reveal/words?seed=${groupSeed}`
        : `/api/games/progressive-reveal/words`;
      const r = await fetch(url, { credentials: "include" });
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json();
    },
    enabled: !hasCustomWords,
    refetchOnMount: seeded ? false : "always",
    gcTime: seeded ? Infinity : 0,
  });

  const words = hasCustomWords ? customWords! : fetchedWords;

  const wordIndexRef = useRef(0);
  const [currentWord, setCurrentWord] = useState<ProgressiveRevealWord | null>(null);
  const [revealed, setRevealed] = useState<boolean[]>([]);
  const [revealCount, setRevealCount] = useState(0);
  const [guess, setGuess] = useState("");
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lives, setLives] = useState(livesCount ?? 3);
  const [wordsCompleted, setWordsCompleted] = useState(0);
  const [gameStatus, setGameStatus] = useState<"playing" | "won" | "lost">("playing");
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [usedWords, setUsedWords] = useState<Set<string>>(new Set());
  const [completionMessage, setCompletionMessage] = useState("");
  const { user } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [lastRevealedIndex, setLastRevealedIndex] = useState<number | null>(null);
  const [hintUsed, setHintUsed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const setupWord = useCallback((word: ProgressiveRevealWord) => {
    setRevealed(new Array(word.word.length).fill(false));
    setRevealCount(0);
    setGuess("");
    setFeedback(null);
    setLastRevealedIndex(null);
    setHintUsed(false);
  }, []);

  const selectNewWord = useCallback((currentUsed: Set<string>, allWords: ProgressiveRevealWord[]) => {
    if (seeded) {
      const idx = wordIndexRef.current;
      if (idx >= allWords.length) {
        playSound("win");
        setGameStatus("won");
        setCompletionMessage(getCompletionMessage(true));
        return;
      }
      wordIndexRef.current = idx + 1;
      const word = allWords[idx];
      setCurrentWord(word);
      setupWord(word);
      setUsedWords(prev => new Set(Array.from(prev).concat(word.word)));
      setTimeout(() => inputRef.current?.focus(), 100);
    } else {
      const available = filterUnseen(allWords, (w) => w.word, "standard")
        .filter(w => !currentUsed.has(w.word));
      if (available.length === 0) {
        playSound("win");
        setGameStatus("won");
        setCompletionMessage(getCompletionMessage(true));
        return;
      }
      const word = available[Math.floor(Math.random() * available.length)];
      setCurrentWord(word);
      setupWord(word);
      setUsedWords(prev => new Set(Array.from(prev).concat(word.word)));
      if (!hasCustomWords) {
        markSeen(word.word, "standard");
      }
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [seeded, setupWord, playSound, filterUnseen, hasCustomWords, markSeen]);

  const lastWordRef = useRef<(typeof words)[0] | null>(null);

  const initGame = useCallback((overrideWord?: (typeof words)[0]) => {
    if (words.length === 0) return;
    resetRecorded();
    wordIndexRef.current = 1;
    setScore(0);
    setStreak(0);
    setLives(livesCount ?? 3);
    setWordsCompleted(0);
    setGameStatus("playing");
    setFeedback(null);
    setCompletionMessage("");
    const wordPool = seeded || hasCustomWords
      ? words
      : filterUnseen(words, (w) => w.word, "standard");
    const firstWord = overrideWord ?? (seeded ? words[0] : wordPool[Math.floor(Math.random() * wordPool.length)]);
    if (!firstWord) return;
    lastWordRef.current = firstWord;
    setCurrentWord(firstWord);
    setupWord(firstWord);
    const initialUsed = new Set([firstWord.word]);
    setUsedWords(initialUsed);
    if (!seeded && !hasCustomWords && !overrideWord) {
      markSeen(firstWord.word, "standard");
    }
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [words, seeded, hasCustomWords, setupWord, resetRecorded, filterUnseen, markSeen]);

  useEffect(() => {
    if (gameStatus === "won" || gameStatus === "lost") {
      reportResult(score, gameStatus === "won");
    }
  }, [gameStatus, score, reportResult]);

  useEffect(() => {
    if (words.length > 0 && !currentWord) {
      initGame();
    }
  }, [words, currentWord, initGame]);

  const handleTileClick = useCallback((index: number) => {
    if (!currentWord || feedback || revealed[index]) return;
    playSound("click");
    const newRevealed = [...revealed];
    newRevealed[index] = true;
    setRevealed(newRevealed);
    setRevealCount(prev => prev + 1);
    setLastRevealedIndex(index);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [currentWord, feedback, revealed, playSound]);

  const basePoints = currentWord
    ? revealCount === 0
      ? BASE_POINTS + ZERO_FLIP_BONUS
      : Math.max(10, BASE_POINTS - Math.max(0, revealCount - 1) * REVEAL_COST)
    : BASE_POINTS + ZERO_FLIP_BONUS;
  const potentialPoints = Math.max(10, basePoints - (hintUsed ? REVEAL_COST : 0));

  const handleGuess = useCallback(() => {
    if (!currentWord || feedback || !guess.trim()) return;
    const upperGuess = guess.trim().toUpperCase();
    if (upperGuess === currentWord.word) {
      playSound("correct");
      setFeedback("correct");
      setRevealed(new Array(currentWord.word.length).fill(true));
      setStreak(prev => prev + 1);
      const rawPoints = revealCount === 0
        ? BASE_POINTS + ZERO_FLIP_BONUS
        : Math.max(10, BASE_POINTS - Math.max(0, revealCount - 1) * REVEAL_COST);
      const points = Math.max(10, rawPoints - (hintUsed ? REVEAL_COST : 0));
      setScore(prev => prev + points);
      setWordsCompleted(prev => prev + 1);
      setTimeout(() => {
        setFeedback(null);
        setUsedWords(prev => {
          selectNewWord(prev, words);
          return prev;
        });
      }, 1500);
    } else {
      playSound("wrong");
      setFeedback("wrong");
      setStreak(0);
      setGuess("");
      setLives(prev => {
        const newLives = prev - 1;
        if (newLives <= 0) {
          setTimeout(() => {
            playSound("lose");
            setGameStatus("lost");
            setCompletionMessage(getCompletionMessage(false));
          }, 800);
        }
        return newLives;
      });
      setTimeout(() => {
        setFeedback(null);
        setTimeout(() => inputRef.current?.focus(), 50);
      }, 1000);
    }
  }, [currentWord, feedback, guess, revealCount, hintUsed, playSound, selectNewWord, words]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleGuess();
  }, [handleGuess]);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-12 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <p className="text-destructive">Failed to load game data</p>
          <Button onClick={() => window.location.reload()} className="mt-4" data-testid="button-retry">
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!currentWord) return null;

  const allRevealed = revealed.every(r => r);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1.5" data-testid="badge-score">
            <Trophy className="h-3.5 w-3.5" />
            <AnimatedNumber value={score} /> pts
          </Badge>
          <StreakIndicator streak={streak} />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1" data-testid="lives-display">
            {Array.from({ length: 3 }).map((_, i) => (
              <motion.div
                key={i}
                initial={{ scale: 1 }}
                animate={{ scale: i < lives ? 1 : 0.8, opacity: i < lives ? 1 : 0.3 }}
              >
                <Heart
                  className={`h-5 w-5 ${
                    i < lives
                      ? "fill-destructive text-destructive"
                      : "fill-muted text-muted-foreground"
                  }`}
                />
              </motion.div>
            ))}
          </div>
          {!locked && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => initGame()}
              className="gap-1.5"
              data-testid="button-restart"
            >
              <RotateCcw className="h-4 w-4" />
              Restart
            </Button>
          )}
          {!locked && gameStatus === "playing" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setGameStatus("lost"); setCompletionMessage(getCompletionMessage(false)); }}
              className="gap-1.5"
              data-testid="button-end-game"
            >
              End Game
            </Button>
          )}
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
                  <Badge variant="secondary" data-testid="badge-subcategory">
                    {currentWord.subcategory}
                  </Badge>
                  <p className="text-sm text-muted-foreground">
                    {currentWord.word.length} letters — guess blind for bonus points! First tile is always free.
                  </p>
                  {currentWord.hint && !hintUsed && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setHintUsed(true)}
                      className="text-muted-foreground"
                      data-testid="button-hint"
                    >
                      <Lightbulb className="mr-2 h-4 w-4" />
                      Show Hint (−{REVEAL_COST} pts)
                    </Button>
                  )}
                  {currentWord.hint && hintUsed && (
                    <p className="text-sm text-muted-foreground italic" data-testid="text-hint">
                      {currentWord.hint}
                    </p>
                  )}
                </div>

                <motion.div
                  key={currentWord.word}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-center gap-1.5 sm:gap-2 flex-wrap"
                >
                  {currentWord.word.split("").map((letter, index) => (
                    <motion.button
                      key={`tile-${index}`}
                      initial={{ opacity: 0, rotateY: 180 }}
                      animate={{
                        opacity: 1,
                        rotateY: revealed[index] ? 0 : 180,
                        scale: lastRevealedIndex === index ? [1, 1.15, 1] : 1,
                      }}
                      transition={{
                        delay: revealed[index] ? 0 : index * 0.05,
                        duration: 0.4,
                        type: "spring",
                        stiffness: 200,
                      }}
                      onClick={() => handleTileClick(index)}
                      disabled={revealed[index] || !!feedback}
                      className={`w-10 h-12 sm:w-12 sm:h-14 flex items-center justify-center text-xl font-bold rounded-md transition-colors ${
                        revealed[index]
                          ? feedback === "correct"
                            ? "bg-accent text-accent-foreground"
                            : "bg-secondary text-secondary-foreground"
                          : "bg-primary text-primary-foreground cursor-pointer hover-elevate"
                      }`}
                      style={{ perspective: "600px" }}
                      data-testid={`tile-${index}`}
                    >
                      <span style={{ transform: revealed[index] ? "rotateY(0deg)" : "rotateY(180deg)", display: "inline-block" }}>
                        {revealed[index] ? letter : "?"}
                      </span>
                    </motion.button>
                  ))}
                </motion.div>

                <div className="text-center">
                  <div className="flex items-center justify-center gap-2 text-sm">
                    <Eye className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">{revealCount} revealed</span>
                    <span className="text-muted-foreground">—</span>
                    <span className={`font-semibold ${potentialPoints > 100 ? "text-accent" : potentialPoints > 50 ? "text-chart-3" : "text-destructive"}`}>
                      {potentialPoints} pts available
                    </span>
                  </div>
                </div>

                <div aria-live="polite" className="min-h-[1.5rem] flex items-center justify-center">
                  <AnimatePresence>
                    {feedback === "wrong" && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="text-center"
                      >
                        <p className="text-sm text-destructive font-medium">
                          Not quite — try again!
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex gap-2 max-w-sm mx-auto">
                  <Input
                    ref={inputRef}
                    value={guess}
                    onChange={(e) => setGuess(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())}
                    onKeyDown={handleKeyDown}
                    placeholder="Type your guess..."
                    disabled={!!feedback}
                    className="text-center font-semibold uppercase tracking-wider"
                    data-testid="input-guess"
                  />
                  <Button
                    onClick={handleGuess}
                    disabled={!guess.trim() || !!feedback}
                    data-testid="button-guess"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>

                {allRevealed && !feedback && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-center"
                  >
                    <p className="text-sm text-muted-foreground">
                      All letters revealed — type the word to continue
                    </p>
                  </motion.div>
                )}

                <div className="text-center text-sm text-muted-foreground" data-testid="text-progress">
                  Words completed: {wordsCompleted} / {words.length}
                </div>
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
                <h3 className="text-2xl font-bold">
                  {gameStatus === "won" ? "Master Revealer!" : "Game Over"}
                </h3>
                <p className="text-muted-foreground">
                  {gameStatus === "won"
                    ? "You revealed and guessed all the words!"
                    : `The word was "${currentWord.word}"`}
                </p>
                <p className="text-sm italic text-muted-foreground mt-2" data-testid="text-completion-message"><CompletionMessageText message={completionMessage} /></p>
                <div className="space-y-1">
                  <div className="text-3xl font-bold text-primary"><AnimatedNumber value={score} /> points</div>
                  <div className="text-sm text-muted-foreground">
                    {wordsCompleted} words completed
                  </div>
                  {personalBest > 0 && (
                    <p className="text-sm text-muted-foreground" data-testid="text-personal-best">
                      Personal Best: {personalBest} pts
                    </p>
                  )}
                </div>
                <ShareResults
                  gameName="Word Reveal: Tile Tap"
                  gameSlug="progressive-reveal"
                  score={score}
                  wordsCompleted={wordsCompleted}
                  isWin={gameStatus === "won"}
                />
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
                    <Button onClick={() => initGame(lastWordRef.current ?? undefined)} className="bg-sky-500 hover:bg-sky-600 text-white border-0" data-testid="button-replay">
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Replay
                    </Button>
                    <Button onClick={() => initGame()} className="bg-emerald-500 hover:bg-emerald-600 text-white border-0" data-testid="button-play-again">
                      Play Again
                    </Button>
                    <Button onClick={() => navigate("/games/progressive-reveal")} className="bg-amber-500 hover:bg-amber-600 text-white border-0" data-testid="button-main-menu">
                      Main Menu
                    </Button>
                    <TryAnotherGameButton currentSlug="progressive-reveal" />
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
