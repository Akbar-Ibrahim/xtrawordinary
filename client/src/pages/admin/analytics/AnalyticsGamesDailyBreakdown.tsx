import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AnalyticsGameDailyReport, Game } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AnalyticsCount } from "./AnalyticsCount";

const PAGE_SIZE = 25;

export function AnalyticsGamesDailyBreakdown({
  rows,
  catalog,
}: {
  rows: AnalyticsGameDailyReport[];
  catalog: Game[];
}) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const firstRow = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = rows.slice(firstRow, firstRow + PAGE_SIZE);
  const names = Object.fromEntries(catalog.map((game) => [game.slug, game.name]));

  useEffect(() => {
    setPage(1);
  }, [rows]);

  return (
    <Card>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Daily breakdown</p>
        <CardTitle className="text-xl">Game activity by day (UTC)</CardTitle>
        <p className="text-sm text-muted-foreground">
          Starts and completions are grouped by date, game, and mode. Results follow the selected date and game/mode filters.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {rows.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-2 py-3 font-medium">Date</th>
                    <th className="px-2 py-3 font-medium">Game</th>
                    <th className="px-2 py-3 font-medium">Mode</th>
                    <th className="px-2 py-3 text-right font-medium">Starts</th>
                    <th className="px-2 py-3 text-right font-medium">Completions</th>
                    <th className="px-2 py-3 text-right font-medium">Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => {
                    const gameName = names[row.gameSlug] ?? row.gameSlug;
                    return (
                      <tr key={`${row.date}-${row.gameSlug}-${row.gameMode}`} className="border-b last:border-0">
                        <td className="px-2 py-3 tabular-nums">{row.date}</td>
                        <td className="px-2 py-3 font-medium">{gameName}</td>
                        <td className="px-2 py-3 capitalize text-muted-foreground">{row.gameMode}</td>
                        <td className="px-2 py-3 text-right tabular-nums">
                          <AnalyticsCount value={row.starts} label={`${row.date} ${gameName} ${row.gameMode} starts`} />
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums">
                          <AnalyticsCount value={row.completions} label={`${row.date} ${gameName} ${row.gameMode} completions`} />
                        </td>
                        <td className="px-2 py-3 text-right font-semibold">{row.completionRate.toFixed(1)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.length > PAGE_SIZE && (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground" aria-live="polite">
                  Showing {firstRow + 1}–{Math.min(firstRow + PAGE_SIZE, rows.length)} of {rows.length} daily groups
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Previous daily game activity page"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">Previous</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Next daily game activity page"
                    disabled={currentPage >= pageCount}
                    onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">Next</span>
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="py-8 text-center text-sm text-muted-foreground">No daily game activity in this range.</div>
        )}
      </CardContent>
    </Card>
  );
}
