import { z } from "zod";

export const analyticsEventNameSchema = z.enum([
  "page_view",
  "game_start",
  "game_completion",
  "registration",
]);

export const analyticsEventSchema = z.object({
  eventName: analyticsEventNameSchema,
  visitorId: z.string().min(1).max(64).regex(/^[A-Za-z0-9:_-]+$/),
  sessionId: z.string().min(1).max(64).regex(/^[A-Za-z0-9:_-]+$/),
  dedupeKey: z.string().min(1).max(128).regex(/^[A-Za-z0-9:_-]+$/),
  route: z.string().max(255).optional(),
  gameSlug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/).optional(),
  gameMode: z.string().min(1).max(32).regex(/^[a-z0-9_-]+$/).optional(),
});

export const analyticsClientEventSchema = analyticsEventSchema.omit({
  visitorId: true,
  sessionId: true,
});

export type AnalyticsEventInput = z.infer<typeof analyticsEventSchema>;
export type AnalyticsEventName = z.infer<typeof analyticsEventNameSchema>;

export interface AnalyticsEventRecord extends AnalyticsEventInput {
  userId?: number | null;
  occurredAt: string;
}

export interface AnalyticsDailyReport {
  date: string;
  uniqueVisitors: number;
  sessions: number;
  gameStarts: number;
  gameCompletions: number;
  registrations: number;
}

export interface AnalyticsGameReport {
  gameSlug: string;
  gameMode: string;
  starts: number;
  completions: number;
  completionRate: number;
}

export interface AnalyticsGameDailyReport extends AnalyticsGameReport {
  date: string;
}

export interface AnalyticsExplorePageReport {
  route: string;
  pageViews: number;
  uniqueVisitors: number;
  sessions: number;
}

export interface AnalyticsExplorePageDailyReport extends AnalyticsExplorePageReport {
  date: string;
}

export interface AnalyticsFunnelReport {
  visitors: number;
  gameStarters: number;
  gameCompleters: number;
  registrations: number;
  postRegistrationPlayers: number;
  visitorToGameStartRate: number;
  gameStartToCompletionRate: number;
  visitorToRegistrationRate: number;
  registrationToPlayRate: number;
}

export interface AnalyticsAudienceReport {
  newVisitors: number;
  returningVisitors: number;
  /** Each visitor's earliest session in retained analytics history. */
  firstObservedSessions: number;
  /** All other distinct sessions in the selected date range. */
  subsequentSessions: number;
  returningVisitorRate: number;
}

export interface AnalyticsRetentionCohort {
  cohortDate: string;
  visitors: number;
  day1: number | null;
  day7: number | null;
  day30: number | null;
}

export interface AnalyticsRegistrationRetentionCohort {
  cohortDate: string;
  registeredUsers: number;
  day1: number | null;
  day7: number | null;
  day30: number | null;
}

export interface AnalyticsSignupToPlayMetrics {
  registeredUsers: number;
  firstGameStartSameSession: number;
  firstGameStartLaterSessionWithin1Day: number | null;
  firstGameStartLaterSessionWithin7Days: number | null;
  firstGameStartLaterSessionWithin14Days: number | null;
  firstGameStartLaterSessionWithin30Days: number | null;
  firstGameCompletionSameSession: number;
  firstGameCompletionLaterSessionWithin1Day: number | null;
  firstGameCompletionLaterSessionWithin7Days: number | null;
  firstGameCompletionLaterSessionWithin14Days: number | null;
  firstGameCompletionLaterSessionWithin30Days: number | null;
  medianMinutesToFirstGameStart: number | null;
  medianMinutesToFirstGameCompletion: number | null;
}

export interface AnalyticsSignupToPlayCohort extends AnalyticsSignupToPlayMetrics {
  cohortDate: string;
}

export interface AnalyticsSignupToPlayGame extends AnalyticsSignupToPlayMetrics {
  gameSlug: string;
  gameMode: string;
}

export interface AnalyticsSignupToPlayGameCohort extends AnalyticsSignupToPlayMetrics {
  cohortDate: string;
  gameSlug: string;
  gameMode: string;
}

export interface AnalyticsComparisonMetric {
  current: number;
  previous: number;
  changePercent: number | null;
}

export interface AnalyticsComparisonReport {
  uniqueVisitors: AnalyticsComparisonMetric;
  sessions: AnalyticsComparisonMetric;
  gameStarts: AnalyticsComparisonMetric;
  gameCompletions: AnalyticsComparisonMetric;
  registrations: AnalyticsComparisonMetric;
}

export interface AnalyticsReportFilters {
  gameSlug?: string;
  gameMode?: string;
}

export interface AnalyticsReport {
  startDate: string;
  endDate: string;
  filters: AnalyticsReportFilters;
  uniqueVisitorsInRetainedHistory: number;
  totals: Omit<AnalyticsDailyReport, "date">;
  daily: AnalyticsDailyReport[];
  games: AnalyticsGameReport[];
  gamesDaily: AnalyticsGameDailyReport[];
  explorePages: AnalyticsExplorePageReport[];
  explorePagesDaily: AnalyticsExplorePageDailyReport[];
  funnel: AnalyticsFunnelReport;
  audience: AnalyticsAudienceReport;
  retention: AnalyticsRetentionCohort[];
  registrationRetention: AnalyticsRegistrationRetentionCohort[];
  signupToPlay: AnalyticsSignupToPlayCohort[];
  signupToPlayByGame: AnalyticsSignupToPlayGame[];
  signupToPlayByGameCohort: AnalyticsSignupToPlayGameCohort[];
  comparison: AnalyticsComparisonReport;
}