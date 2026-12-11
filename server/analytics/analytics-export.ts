import type { AnalyticsReport } from "@shared/schema";

type CsvValue = string | number | null;

interface AnalyticsMetricRow {
  section: string;
  date?: string;
  gameSlug?: string;
  gameMode?: string;
  route?: string;
  metric: string;
  value: CsvValue;
  previousValue?: CsvValue;
  changePercent?: CsvValue;
  metricScope: string;
}

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function addMetricRow(rows: CsvValue[][], row: AnalyticsMetricRow): void {
  rows.push([
    row.section,
    row.date ?? "",
    row.gameSlug ?? "",
    row.gameMode ?? "",
    row.metric,
    row.value,
    row.previousValue ?? "",
    row.changePercent ?? "",
    row.metricScope,
    row.route ?? "",
  ]);
}

function gameActivityScope(report: AnalyticsReport): string {
  return report.filters.gameSlug || report.filters.gameMode
    ? "game_events_matching_filters"
    : "all_game_events";
}

export function analyticsReportToCsv(report: AnalyticsReport): string {
  const rows: CsvValue[][] = [
    ["section", "date", "game_slug", "game_mode", "metric", "current_value", "previous_value", "change_percent", "metric_scope", "route"],
  ];
  const activityScope = gameActivityScope(report);
  const filters = report.filters;

  for (const [metric, comparison] of Object.entries(report.comparison)) {
    const isGameMetric = metric === "gameStarts" || metric === "gameCompletions";
    addMetricRow(rows, {
      section: "summary",
      gameSlug: isGameMetric ? filters.gameSlug : "",
      gameMode: isGameMetric ? filters.gameMode : "",
      metric,
      value: comparison.current,
      previousValue: comparison.previous,
      changePercent: comparison.changePercent,
      metricScope: isGameMetric ? activityScope : "sitewide",
    });
  }
  for (const day of report.daily) {
    addMetricRow(rows, { section: "daily", date: day.date, metric: "uniqueVisitors", value: day.uniqueVisitors, metricScope: "sitewide" });
    addMetricRow(rows, { section: "daily", date: day.date, metric: "sessions", value: day.sessions, metricScope: "sitewide" });
    addMetricRow(rows, {
      section: "daily",
      date: day.date,
      gameSlug: filters.gameSlug,
      gameMode: filters.gameMode,
      metric: "gameStarts",
      value: day.gameStarts,
      metricScope: activityScope,
    });
    addMetricRow(rows, {
      section: "daily",
      date: day.date,
      gameSlug: filters.gameSlug,
      gameMode: filters.gameMode,
      metric: "gameCompletions",
      value: day.gameCompletions,
      metricScope: activityScope,
    });
    addMetricRow(rows, { section: "daily", date: day.date, metric: "registrations", value: day.registrations, metricScope: "sitewide" });
  }
  for (const game of report.games) {
    addMetricRow(rows, { section: "game", gameSlug: game.gameSlug, gameMode: game.gameMode, metric: "starts", value: game.starts, metricScope: "game_mode_breakdown" });
    addMetricRow(rows, { section: "game", gameSlug: game.gameSlug, gameMode: game.gameMode, metric: "completions", value: game.completions, metricScope: "game_mode_breakdown" });
    addMetricRow(rows, { section: "game", gameSlug: game.gameSlug, gameMode: game.gameMode, metric: "completionRate", value: game.completionRate, metricScope: "game_mode_breakdown" });
  }
  for (const game of report.gamesDaily) {
    addMetricRow(rows, { section: "game_daily", date: game.date, gameSlug: game.gameSlug, gameMode: game.gameMode, metric: "starts", value: game.starts, metricScope: "game_mode_day_breakdown" });
    addMetricRow(rows, { section: "game_daily", date: game.date, gameSlug: game.gameSlug, gameMode: game.gameMode, metric: "completions", value: game.completions, metricScope: "game_mode_day_breakdown" });
    addMetricRow(rows, { section: "game_daily", date: game.date, gameSlug: game.gameSlug, gameMode: game.gameMode, metric: "completionRate", value: game.completionRate, metricScope: "game_mode_day_breakdown" });
  }
  for (const page of report.explorePages) {
    addMetricRow(rows, {
      section: "explore_page",
      route: page.route,
      metric: "pageViews",
      value: page.pageViews,
      metricScope: "explore_page",
    });
    addMetricRow(rows, {
      section: "explore_page",
      route: page.route,
      metric: "uniqueVisitors",
      value: page.uniqueVisitors,
      metricScope: "explore_page",
    });
    addMetricRow(rows, {
      section: "explore_page",
      route: page.route,
      metric: "sessions",
      value: page.sessions,
      metricScope: "explore_page",
    });
  }
  for (const page of report.explorePagesDaily) {
    addMetricRow(rows, {
      section: "explore_page_daily",
      date: page.date,
      route: page.route,
      metric: "pageViews",
      value: page.pageViews,
      metricScope: "explore_page_day",
    });
    addMetricRow(rows, {
      section: "explore_page_daily",
      date: page.date,
      route: page.route,
      metric: "uniqueVisitors",
      value: page.uniqueVisitors,
      metricScope: "explore_page_day",
    });
    addMetricRow(rows, {
      section: "explore_page_daily",
      date: page.date,
      route: page.route,
      metric: "sessions",
      value: page.sessions,
      metricScope: "explore_page_day",
    });
  }
  for (const [metric, value] of Object.entries(report.funnel)) {
    const isSitewide = metric === "visitors" || metric === "registrations" || metric === "visitorToRegistrationRate";
    const isMixed = metric === "visitorToGameStartRate" || metric === "registrationToPlayRate";
    addMetricRow(rows, {
      section: "funnel",
      gameSlug: isSitewide ? "" : filters.gameSlug,
      gameMode: isSitewide ? "" : filters.gameMode,
      metric,
      value,
      metricScope: isSitewide
        ? "sitewide"
        : isMixed
          ? `sitewide_and_${activityScope}`
          : activityScope,
    });
  }
  for (const [metric, value] of Object.entries(report.audience)) {
    addMetricRow(rows, { section: "audience", metric, value, metricScope: "sitewide" });
  }
  for (const cohort of report.retention) {
    addMetricRow(rows, { section: "retention", date: cohort.cohortDate, metric: "cohortVisitors", value: cohort.visitors, metricScope: "sitewide" });
    addMetricRow(rows, { section: "retention", date: cohort.cohortDate, metric: "day1Returning", value: cohort.day1, metricScope: "sitewide" });
    addMetricRow(rows, { section: "retention", date: cohort.cohortDate, metric: "day7Returning", value: cohort.day7, metricScope: "sitewide" });
    addMetricRow(rows, { section: "retention", date: cohort.cohortDate, metric: "day30Returning", value: cohort.day30, metricScope: "sitewide" });
  }
  for (const cohort of report.registrationRetention) {
    addMetricRow(rows, { section: "registration_retention", date: cohort.cohortDate, metric: "registeredUsers", value: cohort.registeredUsers, metricScope: "sitewide" });
    addMetricRow(rows, { section: "registration_retention", date: cohort.cohortDate, metric: "day1Returning", value: cohort.day1, metricScope: "sitewide" });
    addMetricRow(rows, { section: "registration_retention", date: cohort.cohortDate, metric: "day7Returning", value: cohort.day7, metricScope: "sitewide" });
    addMetricRow(rows, { section: "registration_retention", date: cohort.cohortDate, metric: "day30Returning", value: cohort.day30, metricScope: "sitewide" });
  }
  for (const cohort of report.signupToPlay) {
    const metrics = [
      ["registeredUsers", cohort.registeredUsers],
      ["firstGameStartSameSession", cohort.firstGameStartSameSession],
      ["firstGameStartLaterSessionWithin1Day", cohort.firstGameStartLaterSessionWithin1Day],
      ["firstGameStartLaterSessionWithin7Days", cohort.firstGameStartLaterSessionWithin7Days],
      ["firstGameStartLaterSessionWithin14Days", cohort.firstGameStartLaterSessionWithin14Days],
      ["firstGameStartLaterSessionWithin30Days", cohort.firstGameStartLaterSessionWithin30Days],
      ["medianMinutesToFirstGameStart", cohort.medianMinutesToFirstGameStart],
      ["firstGameCompletionSameSession", cohort.firstGameCompletionSameSession],
      ["firstGameCompletionLaterSessionWithin1Day", cohort.firstGameCompletionLaterSessionWithin1Day],
      ["firstGameCompletionLaterSessionWithin7Days", cohort.firstGameCompletionLaterSessionWithin7Days],
      ["firstGameCompletionLaterSessionWithin14Days", cohort.firstGameCompletionLaterSessionWithin14Days],
      ["firstGameCompletionLaterSessionWithin30Days", cohort.firstGameCompletionLaterSessionWithin30Days],
      ["medianMinutesToFirstGameCompletion", cohort.medianMinutesToFirstGameCompletion],
    ] as const;
    for (const [metric, value] of metrics) {
      addMetricRow(rows, {
        section: "signup_to_play",
        date: cohort.cohortDate,
        metric,
        value,
        metricScope: "signup_cohort_all_games",
      });
    }
  }
  for (const game of report.signupToPlayByGame) {
    const metrics = [
      ["registeredUsers", game.registeredUsers],
      ["firstGameStartSameSession", game.firstGameStartSameSession],
      ["firstGameStartLaterSessionWithin1Day", game.firstGameStartLaterSessionWithin1Day],
      ["firstGameStartLaterSessionWithin7Days", game.firstGameStartLaterSessionWithin7Days],
      ["firstGameStartLaterSessionWithin14Days", game.firstGameStartLaterSessionWithin14Days],
      ["firstGameStartLaterSessionWithin30Days", game.firstGameStartLaterSessionWithin30Days],
      ["medianMinutesToFirstGameStart", game.medianMinutesToFirstGameStart],
      ["firstGameCompletionSameSession", game.firstGameCompletionSameSession],
      ["firstGameCompletionLaterSessionWithin1Day", game.firstGameCompletionLaterSessionWithin1Day],
      ["firstGameCompletionLaterSessionWithin7Days", game.firstGameCompletionLaterSessionWithin7Days],
      ["firstGameCompletionLaterSessionWithin14Days", game.firstGameCompletionLaterSessionWithin14Days],
      ["firstGameCompletionLaterSessionWithin30Days", game.firstGameCompletionLaterSessionWithin30Days],
      ["medianMinutesToFirstGameCompletion", game.medianMinutesToFirstGameCompletion],
    ] as const;
    for (const [metric, value] of metrics) {
      addMetricRow(rows, {
        section: "signup_to_play_by_game",
        gameSlug: game.gameSlug,
        gameMode: game.gameMode,
        metric,
        value,
        metricScope: "signup_cohort_by_game_mode",
      });
    }
  }
  for (const cohortGame of report.signupToPlayByGameCohort) {
    const metrics = [
      ["registeredUsers", cohortGame.registeredUsers],
      ["firstGameStartSameSession", cohortGame.firstGameStartSameSession],
      ["firstGameStartLaterSessionWithin1Day", cohortGame.firstGameStartLaterSessionWithin1Day],
      ["firstGameStartLaterSessionWithin7Days", cohortGame.firstGameStartLaterSessionWithin7Days],
      ["firstGameStartLaterSessionWithin14Days", cohortGame.firstGameStartLaterSessionWithin14Days],
      ["firstGameStartLaterSessionWithin30Days", cohortGame.firstGameStartLaterSessionWithin30Days],
      ["medianMinutesToFirstGameStart", cohortGame.medianMinutesToFirstGameStart],
      ["firstGameCompletionSameSession", cohortGame.firstGameCompletionSameSession],
      ["firstGameCompletionLaterSessionWithin1Day", cohortGame.firstGameCompletionLaterSessionWithin1Day],
      ["firstGameCompletionLaterSessionWithin7Days", cohortGame.firstGameCompletionLaterSessionWithin7Days],
      ["firstGameCompletionLaterSessionWithin14Days", cohortGame.firstGameCompletionLaterSessionWithin14Days],
      ["firstGameCompletionLaterSessionWithin30Days", cohortGame.firstGameCompletionLaterSessionWithin30Days],
      ["medianMinutesToFirstGameCompletion", cohortGame.medianMinutesToFirstGameCompletion],
    ] as const;
    for (const [metric, value] of metrics) {
      addMetricRow(rows, {
        section: "signup_to_play_by_game_mode_cohort",
        date: cohortGame.cohortDate,
        gameSlug: cohortGame.gameSlug,
        gameMode: cohortGame.gameMode,
        metric,
        value,
        metricScope: "signup_date_game_mode_cohort",
      });
    }
  }

  return `${rows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
}