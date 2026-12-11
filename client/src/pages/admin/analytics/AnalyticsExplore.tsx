import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  EXPLORE_DIRECTORY,
  getExploreMetadata,
} from "@shared/explore-catalogue";
import type {
  AnalyticsExplorePageDailyReport,
  AnalyticsExplorePageReport,
} from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AnalyticsCount } from "./AnalyticsCount";

const DAILY_PAGE_SIZE = 20;

function pageTitle(route: string): string {
  return getExploreMetadata(route)?.title ?? route;
}

export function AnalyticsExplore({
  pages,
  dailyPages,
}: {
  pages: AnalyticsExplorePageReport[];
  dailyPages: AnalyticsExplorePageDailyReport[];
}) {
  const [selectedRoute, setSelectedRoute] = useState(
    () => pages.find((page) => page.route === EXPLORE_DIRECTORY.path)?.route ?? pages[0]?.route ?? "",
  );
  const [page, setPage] = useState(1);
  const routeDailyPages = useMemo(
    () => dailyPages.filter((day) => day.route === selectedRoute),
    [dailyPages, selectedRoute],
  );
  const pageCount = Math.max(1, Math.ceil(routeDailyPages.length / DAILY_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const firstRow = (currentPage - 1) * DAILY_PAGE_SIZE;
  const visibleDays = routeDailyPages.slice(firstRow, firstRow + DAILY_PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [selectedRoute]);

  return (
    <div className="space-y-6" data-testid="analytics-explore">
      <Card>
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Explore traffic</p>
          <CardTitle className="text-xl">Visits by Explore page</CardTitle>
          <p className="text-sm text-muted-foreground">
            Page views count each visit. Visitors and sessions are unique per page for the selected date range.
            Game and mode filters do not affect these totals.
          </p>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th scope="col" className="px-2 py-3 font-medium">Explore page</th>
                <th scope="col" className="px-2 py-3 text-right font-medium">Page views</th>
                <th scope="col" className="px-2 py-3 text-right font-medium">Unique visitors</th>
                <th scope="col" className="px-2 py-3 text-right font-medium">Sessions</th>
              </tr>
            </thead>
            <tbody>
              {pages.map((entry) => {
                const title = pageTitle(entry.route);
                return (
                  <tr key={entry.route} className="border-b last:border-0" data-testid="analytics-explore-page-row">
                    <th scope="row" className="px-2 py-3 text-left font-medium">
                      <span>{title}</span>
                      <span className="ml-2 block font-normal text-muted-foreground sm:inline">{entry.route}</span>
                    </th>
                    <td className="px-2 py-3 text-right tabular-nums">
                      <AnalyticsCount value={entry.pageViews} label={`${title} page views`} />
                    </td>
                    <td className="px-2 py-3 text-right tabular-nums">
                      <AnalyticsCount value={entry.uniqueVisitors} label={`${title} unique visitors`} />
                    </td>
                    <td className="px-2 py-3 text-right tabular-nums">
                      <AnalyticsCount value={entry.sessions} label={`${title} sessions`} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Daily breakdown</p>
          <CardTitle className="text-xl">Explore visits by day (UTC)</CardTitle>
          <p className="text-sm text-muted-foreground">
            Choose an Explore page to see its daily page views, visitors, and sessions.
          </p>
          <label htmlFor="analytics-explore-route" className="pt-2 text-sm font-medium">
            Explore page
          </label>
          <select
            id="analytics-explore-route"
            aria-label="Explore page for daily breakdown"
            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm sm:max-w-sm"
            value={selectedRoute}
            onChange={(event) => setSelectedRoute(event.target.value)}
          >
            {pages.map((entry) => (
              <option key={entry.route} value={entry.route}>{pageTitle(entry.route)}</option>
            ))}
          </select>
        </CardHeader>
        <CardContent className="space-y-4">
          {visibleDays.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th scope="col" className="px-2 py-3 font-medium">Date</th>
                      <th scope="col" className="px-2 py-3 text-right font-medium">Page views</th>
                      <th scope="col" className="px-2 py-3 text-right font-medium">Unique visitors</th>
                      <th scope="col" className="px-2 py-3 text-right font-medium">Sessions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleDays.map((day) => (
                      <tr key={`${day.date}-${day.route}`} className="border-b last:border-0">
                        <th scope="row" className="px-2 py-3 text-left font-medium tabular-nums">{day.date}</th>
                        <td className="px-2 py-3 text-right tabular-nums">
                          <AnalyticsCount value={day.pageViews} label={`${day.date} ${pageTitle(day.route)} page views`} />
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums">
                          <AnalyticsCount value={day.uniqueVisitors} label={`${day.date} ${pageTitle(day.route)} unique visitors`} />
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums">
                          <AnalyticsCount value={day.sessions} label={`${day.date} ${pageTitle(day.route)} sessions`} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {routeDailyPages.length > DAILY_PAGE_SIZE && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground" aria-live="polite">
                    Showing {firstRow + 1}–{Math.min(firstRow + DAILY_PAGE_SIZE, routeDailyPages.length)} of {routeDailyPages.length} days
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label="Previous Explore daily analytics page"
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
                      aria-label="Next Explore daily analytics page"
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
            <p className="py-8 text-center text-sm text-muted-foreground">No Explore page views in this date range.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
