import { ArrowRight, Plus } from "lucide-react";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import {
  DOUBLE_SWAP_EXAMPLE_CHAIN,
  getDoubleSwapReplacement,
} from "./double-swap-example";

function SpotlightCard({
  href,
  title,
  description,
  children,
}: {
  href: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group block min-w-[86%] snap-start rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-w-0"
    >
      <Card className="h-full min-h-[300px] overflow-hidden border-primary/15 bg-card transition-colors group-hover:border-primary/40 sm:min-h-[340px]">
        <CardContent className="flex h-full flex-col p-4 sm:p-5">
          <div className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Game spotlight
          </div>
          <h3 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          {children}
          <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-primary">
            Play {title}
            <ArrowRight
              aria-hidden="true"
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
            />
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}

function WordFusionSpotlight() {
  return (
    <SpotlightCard
      href="/game/word-fusion"
      title="Word Fusion"
      description="Combine the letters from multiple words to make one new word."
    >
      <div className="mt-5 grid flex-1 grid-cols-[minmax(0,1fr)_88px] items-center gap-1 sm:grid-cols-[minmax(0,1fr)_128px]">
        <div
          role="img"
          aria-label="Example: BUT plus NOT can form BUTTON"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span aria-hidden="true" className="rounded-md border border-violet-500/20 bg-background px-2 py-1 text-sm font-bold tracking-wide shadow-sm">BUT</span>
          <Plus aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span aria-hidden="true" className="rounded-md border border-emerald-500/20 bg-background px-2 py-1 text-sm font-bold tracking-wide shadow-sm">NOT</span>
          <ArrowRight aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span aria-hidden="true" className="rounded-md border border-amber-500/30 bg-amber-400/15 px-2 py-1 text-sm font-bold tracking-wide shadow-sm">BUTTON</span>
        </div>
        <img
          src="/images/home/word-fusion-teaser.webp"
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="h-20 w-20 object-contain sm:h-28 sm:w-28"
        />
      </div>
    </SpotlightCard>
  );
}

function DoubleSwapLadder() {
  return (
    <div
      role="img"
      aria-label={`Double Swap example: ${DOUBLE_SWAP_EXAMPLE_CHAIN.slice(1)
        .map((word, index) => {
          const previousWord = DOUBLE_SWAP_EXAMPLE_CHAIN[index];
          const replacement = getDoubleSwapReplacement(previousWord, word);
          return `${previousWord} replaces ${replacement.removedLetters} with ${replacement.addedLetters} to make ${word}`;
        })
        .join("; ")}`}
      className="mt-4 flex flex-1 flex-col items-start justify-center gap-1.5"
    >
      {DOUBLE_SWAP_EXAMPLE_CHAIN.map((word, index) => {
        const previousWord = DOUBLE_SWAP_EXAMPLE_CHAIN[index - 1];
        const changedIndexes = previousWord
          ? new Set(getDoubleSwapReplacement(previousWord, word).addedLetterIndexes)
          : new Set<number>();

        return (
          <div
            key={word}
            aria-hidden="true"
            className="flex items-center gap-1"
            data-testid={`double-swap-example-rung-${index}`}
          >
            {Array.from(word).map((letter, letterIndex) => {
              const isStart = index === 0;
              const isReplacement = changedIndexes.has(letterIndex);
              const tileClass = isStart
                ? "border-primary bg-primary text-primary-foreground"
                : isReplacement
                  ? "border-amber-500 bg-amber-500 text-white shadow-sm"
                  : "border-border bg-background text-foreground";

              return (
                <span
                  key={`${word}-${letterIndex}`}
                  className={`flex h-7 w-7 items-center justify-center rounded-md border-2 text-xs font-bold sm:h-8 sm:w-8 sm:text-sm ${tileClass}`}
                >
                  {letter}
                </span>
              );
            })}
          </div>
        );
      })}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-primary" />
          Starting word
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
          Two replacement letters
        </span>
      </div>
    </div>
  );
}

function DoubleSwapSpotlight() {
  return (
    <SpotlightCard
      href="/game/ladder-rush-double"
      title="Ladder Rush: Double Swap"
      description="Replace any two letters at each step; the remaining letters can move."
    >
      <DoubleSwapLadder />
    </SpotlightCard>
  );
}

export function HomeGameSpotlightRow() {
  return (
    <section className="mb-8" aria-labelledby="home-game-spotlights-title" data-testid="home-game-spotlights">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="home-game-spotlights-title" className="text-lg font-bold tracking-tight">
            See how games play
          </h2>
          <p className="text-sm text-muted-foreground">
            Quick examples from the full game list below.
          </p>
        </div>
        <p className="shrink-0 text-xs text-muted-foreground sm:hidden">Swipe for more →</p>
      </div>
      <div
        role="region"
        aria-label="Game examples; swipe horizontally on small screens"
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-2 scrollbar-none sm:grid sm:grid-cols-2 sm:overflow-visible"
        data-testid="home-game-spotlight-cards"
      >
        <WordFusionSpotlight />
        <DoubleSwapSpotlight />
      </div>
    </section>
  );
}
