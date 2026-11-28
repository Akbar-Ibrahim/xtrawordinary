/**
 * Non-Explore client routes. A regression test compares this list and the
 * Explore catalogue against App's Route declarations to prevent drift.
 */
export const PAGE_ROUTES = [
  "/", "/game/:slug", "/stats", "/achievements", "/daily", "/leaderboard",
  "/verify-email", "/reset-password", "/about", "/admin", "/u/:username",
  "/profile/:id", "/friends", "/groups", "/groups/browse", "/groups/:id",
  "/groups/:id/rounds/:roundId/play", "/groups/:id/seasons/:seasonId",
  "/quiz/:code/results", "/quiz/:code", "/create-quiz", "/my-quizzes",
  "/duels", "/duels/leaderboard", "/word-wars",
  "/word-wars/:id/match/:matchId", "/word-wars/:id",
  "/guild-wars", "/guild-wars/:id/match/:matchId", "/guild-wars/:id",
  "/duel/:roomCode", "/team-race/:roomCode", "/settings/notifications",
  "/pricing", "/contact", "/privacy", "/terms",
] as const;
