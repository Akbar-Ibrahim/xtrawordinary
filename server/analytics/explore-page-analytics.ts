import {
  EXPLORE_ALIAS,
  EXPLORE_DIRECTORY,
  EXPLORE_GAMES,
} from "@shared/explore-catalogue";
import type {
  AnalyticsEventRecord,
  AnalyticsExplorePageDailyReport,
  AnalyticsExplorePageReport,
} from "@shared/schema";

type PageCounts = {
  pageViews: number;
  visitors: Set<string>;
  sessions: Set<string>;
};

const EXPLORE_ROUTES = [
  EXPLORE_DIRECTORY.path,
  ...EXPLORE_GAMES.map((page) => page.path),
];
const EXPLORE_ROUTE_SET = new Set(EXPLORE_ROUTES);
const SESSION_SEPARATOR = "\u0000";

function emptyPageCounts(): PageCounts {
  return { pageViews: 0, visitors: new Set(), sessions: new Set() };
}

function normalizeExploreRoute(route?: string): string | null {
  const path = route?.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  const canonicalRoute = path === EXPLORE_ALIAS.from ? EXPLORE_ALIAS.to : path;
  return EXPLORE_ROUTE_SET.has(canonicalRoute) ? canonicalRoute : null;
}

function nextDate(date: string): string {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

function serializePageCounts(route: string, counts: PageCounts): AnalyticsExplorePageReport {
  return {
    route,
    pageViews: counts.pageViews,
    uniqueVisitors: counts.visitors.size,
    sessions: counts.sessions.size,
  };
}

function sessionKey(event: AnalyticsEventRecord): string {
  return `${event.visitorId}${SESSION_SEPARATOR}${event.sessionId}`;
}

export function buildExplorePageAnalytics(
  events: AnalyticsEventRecord[],
  startDate: string,
  endDate: string,
): {
  pages: AnalyticsExplorePageReport[];
  daily: AnalyticsExplorePageDailyReport[];
} {
  const pageCounts = new Map(EXPLORE_ROUTES.map((route) => [route, emptyPageCounts()]));
  const dailyCounts = new Map<string, PageCounts>();

  for (let date = startDate; date <= endDate; date = nextDate(date)) {
    for (const route of EXPLORE_ROUTES) {
      dailyCounts.set(`${date}${SESSION_SEPARATOR}${route}`, emptyPageCounts());
    }
  }

  for (const event of events) {
    if (event.eventName !== "page_view") continue;
    const route = normalizeExploreRoute(event.route);
    if (!route) continue;

    const date = new Date(event.occurredAt).toISOString().slice(0, 10);
    const counts = pageCounts.get(route);
    const daily = dailyCounts.get(`${date}${SESSION_SEPARATOR}${route}`);
    if (!counts || !daily) continue;

    counts.pageViews++;
    counts.visitors.add(event.visitorId);
    counts.sessions.add(sessionKey(event));
    daily.pageViews++;
    daily.visitors.add(event.visitorId);
    daily.sessions.add(sessionKey(event));
  }

  const pages = EXPLORE_ROUTES
    .map((route) => serializePageCounts(route, pageCounts.get(route)!))
    .sort((a, b) => b.pageViews - a.pageViews || a.route.localeCompare(b.route));

  const daily = [...dailyCounts.entries()]
    .map(([key, counts]) => {
      const [date, route] = key.split(SESSION_SEPARATOR);
      return { date, ...serializePageCounts(route, counts) };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.route.localeCompare(b.route));

  return { pages, daily };
}
