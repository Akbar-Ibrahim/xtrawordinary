import { useQuery } from "@tanstack/react-query";
import { ArrowRight, TrendingUp } from "lucide-react";
import { Link } from "wouter";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface PopularGame {
  slug: string;
  name: string;
  starts: number;
}

interface PopularGamesResponse {
  games: PopularGame[];
  periodDays: number;
}

export function PopularGamesPreview() {
  const { data, isLoading, isError } = useQuery<PopularGamesResponse>({
    queryKey: ["/api/games/popular"],
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
  });
  const games = data?.games ?? [];

  return (
    <Card className="border-primary/15 bg-card/90" data-testid="popular-games-preview">
      <CardHeader className="px-4 pb-2 pt-4">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
          Community picks
        </p>
        <h2 className="flex items-center gap-2 text-base font-bold leading-tight">
          <TrendingUp className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          Popular right now
        </h2>
        <p className="text-xs text-muted-foreground">
          Most starts in the last {data?.periodDays ?? 30} days
        </p>
      </CardHeader>
      <CardContent className="px-4 pb-4">
        {isLoading ? (
          <div className="space-y-3 py-2" role="status" aria-live="polite" aria-busy="true">
            <span className="sr-only">Loading popular games</span>
            {[0, 1, 2, 3, 4].map((rank) => (
              <div key={rank} className="flex items-center gap-3">
                <Skeleton className="h-5 w-5 shrink-0 rounded-full" />
                <Skeleton className="h-4 min-w-0 flex-1 rounded" />
                <Skeleton className="h-4 w-12 shrink-0 rounded" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <p className="py-4 text-center text-xs text-muted-foreground" role="status">
            Popular games are temporarily unavailable.
          </p>
        ) : games.length === 0 ? (
          <p className="py-4 text-center text-xs leading-relaxed text-muted-foreground" role="status">
            Game picks will appear here as recent plays come in.
          </p>
        ) : (
          <ol aria-label="Five most-started games in the last 30 days" className="m-0 list-none divide-y divide-border/60 p-0">
            {games.map((game, index) => (
              <li key={game.slug} data-testid={`popular-game-row-${index + 1}`}>
                <Link
                  href={`/game/${game.slug}`}
                  className="flex min-h-11 items-center gap-3 py-2 text-sm transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid={`popular-game-link-${game.slug}`}
                >
                  <span className="w-5 shrink-0 text-center text-xs font-semibold tabular-nums text-muted-foreground">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{game.name}</span>
                  <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {game.starts.toLocaleString()}
                    <span className="sr-only"> game starts</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-3 flex items-center justify-between gap-2 rounded-md border border-primary/20 bg-primary/[0.045] px-3 py-2">
          <span className="text-xs text-muted-foreground">Find a new favorite</span>
          <Link
            href="/"
            className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            data-testid="popular-games-browse"
          >
            Browse games
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
