import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowRight, Crown, Medal, Trophy } from "lucide-react";
import type { LeaderboardEntry } from "@shared/schema";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const RANK_STYLES = [
  { Icon: Crown, color: "text-amber-600", label: "1st" },
  { Icon: Medal, color: "text-slate-500", label: "2nd" },
  { Icon: Medal, color: "text-orange-700", label: "3rd" },
];

export function OverallLeaderboardPreview() {
  const {
    data: entries,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery<LeaderboardEntry[]>({
    queryKey: ["/api/leaderboard"],
    queryFn: async () => {
      const response = await fetch("/api/leaderboard", { credentials: "include" });
      if (!response.ok) throw new Error("Unable to load the leaderboard");
      return response.json();
    },
    staleTime: 60_000,
  });

  const topThree = entries?.slice(0, 3) ?? [];

  return (
    <Card className="border-primary/15 bg-card/90" data-testid="overall-leaderboard-preview">
      <CardHeader className="px-4 pb-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
              The all-rounders
            </p>
            <h2 className="flex items-center gap-2 text-base font-bold leading-tight">
              <Trophy className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              Overall leaderboard
            </h2>
          </div>
          <span className="shrink-0 rounded-full border border-border/70 bg-muted/70 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Top 3
          </span>
        </div>
      </CardHeader>

      <CardContent className="px-4 pb-4">
        {isLoading ? (
          <div className="space-y-3 py-1" role="status" aria-live="polite" aria-busy="true">
            <span className="sr-only">Loading overall leaderboard</span>
            {[0, 1, 2].map((rank) => (
              <div key={rank} className="flex items-center gap-2.5">
                <Skeleton className="h-5 w-5 shrink-0 rounded-full" />
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                <Skeleton className="h-4 min-w-0 flex-1 rounded" />
                <Skeleton className="h-4 w-12 shrink-0 rounded" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="space-y-3 py-3 text-center" role="alert" data-testid="overall-leaderboard-error">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Leaderboard scores couldn&apos;t be loaded. Try again when your connection is back.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching}
              data-testid="overall-leaderboard-retry"
            >
              {isFetching ? "Retrying…" : "Retry"}
            </Button>
          </div>
        ) : topThree.length === 0 ? (
          <div className="py-5 text-center" role="status" aria-live="polite" data-testid="overall-leaderboard-empty">
            <Trophy className="mx-auto mb-2 h-7 w-7 text-muted-foreground/40" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              No scores yet. Your first great run could lead the board.
            </p>
          </div>
        ) : (
          <ol aria-label="Top three overall leaderboard players" className="m-0 list-none divide-y divide-border/60 p-0">
            {topThree.map((entry, index) => {
              const rank = RANK_STYLES[index];
              return (
                <li
                  key={entry.id}
                  className="flex min-w-0 items-center gap-2.5 py-3 first:pt-1 last:pb-1"
                  data-testid={`overall-leaderboard-row-${index + 1}`}
                >
                  <div className="flex w-6 shrink-0 items-center justify-center" aria-label={`Rank ${index + 1}`}>
                    <rank.Icon className={`h-4 w-4 ${rank.color}`} aria-hidden="true" />
                    <span className="sr-only">{rank.label} place</span>
                  </div>
                  <Link
                    href={`/u/${entry.username}`}
                    aria-label={`View ${entry.playerName}'s profile`}
                    className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    data-testid={`overall-leaderboard-avatar-link-${index + 1}`}
                  >
                    <UserAvatar
                      name={entry.playerName}
                      avatarUrl={entry.playerAvatarUrl}
                      className="h-8 w-8 text-[10px]"
                      data-testid={`overall-leaderboard-avatar-${index + 1}`}
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/u/${entry.username}`}
                      className="block break-words text-sm font-semibold leading-snug text-foreground hover:text-primary hover:underline"
                      data-testid={`overall-leaderboard-player-${index + 1}`}
                    >
                      {entry.playerName}
                      <span className="mt-0.5 block break-all text-[10px] font-normal leading-tight text-muted-foreground">
                        @{entry.username}
                      </span>
                    </Link>
                  </div>
                  <span className="shrink-0 text-right font-mono text-sm font-bold tabular-nums text-foreground">
                    <span className="sr-only">Score: </span>
                    {entry.score.toLocaleString()}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        <Link
          href="/leaderboard"
          className="mt-3 flex min-h-9 items-center justify-between gap-2 rounded-md border border-primary/20 bg-primary/[0.045] px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="link-overall-leaderboard"
        >
          <span>Open full leaderboard</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </Link>
      </CardContent>
    </Card>
  );
}
