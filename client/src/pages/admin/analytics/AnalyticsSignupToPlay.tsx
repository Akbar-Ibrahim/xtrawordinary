import type {
  AnalyticsSignupToPlayCohort,
  AnalyticsSignupToPlayGame,
  AnalyticsSignupToPlayGameCohort,
  AnalyticsSignupToPlayMetrics,
} from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AnalyticsCount } from "./AnalyticsCount";

type ActivationCount = number | null;

function ActivationCell({
  value,
  cohort,
  label,
}: {
  value: ActivationCount;
  cohort: Pick<AnalyticsSignupToPlayMetrics, "registeredUsers">;
  label: string;
}) {
  if (value === null) {
    return <span className="text-muted-foreground" aria-label={`${label}: observation window not complete`}>—</span>;
  }
  const rate = cohort.registeredUsers > 0
    ? Math.round((value / cohort.registeredUsers) * 100)
    : 0;
  return (
    <span className="whitespace-nowrap tabular-nums">
      <AnalyticsCount value={value} label={label} /> / {cohort.registeredUsers} · {rate}%
    </span>
  );
}

function formatMedianMinutes(value: number | null): string {
  if (value === null) return "—";
  if (value < 1) return "under 1 min";
  if (value < 60) return `${value} min`;
  if (value < 24 * 60) {
    const hours = value / 60;
    return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hr`;
  }
  const days = value / (24 * 60);
  return `${Number.isInteger(days) ? days : days.toFixed(1)} days`;
}

export function AnalyticsSignupToPlay({
  cohorts,
  games,
  gameModeCohorts,
}: {
  cohorts: AnalyticsSignupToPlayCohort[];
  games: AnalyticsSignupToPlayGame[];
  gameModeCohorts: AnalyticsSignupToPlayGameCohort[];
}) {
  return (
    <Card data-testid="signup-to-play">
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Account activation</p>
        <CardTitle className="text-xl">Signup-to-play cohorts</CardTitle>
        <p className="text-sm text-muted-foreground">
          Accounts grouped by UTC registration date. First game starts and completions are measured from signup across all games, regardless of game filters. Same-session and later-session counts are separate; elapsed-time windows count first activity in a later session. Dashes mark windows not yet fully observed for every account in the cohort. Median times cover first activity within 30 days, including signup-session activity.
        </p>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {cohorts.length ? (
          <table className="w-full min-w-[1500px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th rowSpan={2} className="px-2 py-3 font-medium">Signup date</th>
                <th rowSpan={2} className="px-2 py-3 text-right font-medium">Accounts</th>
                <th colSpan={6} className="px-2 py-3 text-center font-medium">First game start</th>
                <th colSpan={6} className="px-2 py-3 text-center font-medium">First game completion</th>
              </tr>
              <tr className="border-b text-left text-xs text-muted-foreground">
                {["Same session", "Later ≤1 day", "Later ≤7 days", "Later ≤14 days", "Later ≤30 days", "Median time", "Same session", "Later ≤1 day", "Later ≤7 days", "Later ≤14 days", "Later ≤30 days", "Median time"].map((label, index) => (
                  <th key={`${label}-${index}`} className="px-2 py-2 text-right font-medium">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohorts.map((cohort) => (
                <tr key={cohort.cohortDate} className="border-b last:border-0">
                  <td className="px-2 py-3 font-medium">{cohort.cohortDate}</td>
                  <td className="px-2 py-3 text-right tabular-nums">
                    <AnalyticsCount value={cohort.registeredUsers} label={`${cohort.cohortDate} registered accounts`} />
                  </td>
                  <td className="px-2 py-3 text-right">
                    <ActivationCell value={cohort.firstGameStartSameSession} cohort={cohort} label={`${cohort.cohortDate} first game start in signup session`} />
                  </td>
                  <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartLaterSessionWithin1Day} cohort={cohort} label={`${cohort.cohortDate} first game start in a later session within one day`} /></td>
                  <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartLaterSessionWithin7Days} cohort={cohort} label={`${cohort.cohortDate} first game start in a later session within seven days`} /></td>
                  <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartLaterSessionWithin14Days} cohort={cohort} label={`${cohort.cohortDate} first game start in a later session within fourteen days`} /></td>
                  <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartLaterSessionWithin30Days} cohort={cohort} label={`${cohort.cohortDate} first game start in a later session within thirty days`} /></td>
                  <td className="px-2 py-3 text-right tabular-nums">{formatMedianMinutes(cohort.medianMinutesToFirstGameStart)}</td>
                  <td className="px-2 py-3 text-right">
                    <ActivationCell value={cohort.firstGameCompletionSameSession} cohort={cohort} label={`${cohort.cohortDate} first game completion in signup session`} />
                  </td>
                  <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionLaterSessionWithin1Day} cohort={cohort} label={`${cohort.cohortDate} first game completion in a later session within one day`} /></td>
                  <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionLaterSessionWithin7Days} cohort={cohort} label={`${cohort.cohortDate} first game completion in a later session within seven days`} /></td>
                  <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionLaterSessionWithin14Days} cohort={cohort} label={`${cohort.cohortDate} first game completion in a later session within fourteen days`} /></td>
                  <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionLaterSessionWithin30Days} cohort={cohort} label={`${cohort.cohortDate} first game completion in a later session within thirty days`} /></td>
                  <td className="px-2 py-3 text-right tabular-nums">{formatMedianMinutes(cohort.medianMinutesToFirstGameCompletion)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="py-8 text-center text-sm text-muted-foreground">Signup-to-play data needs registered accounts and game activity.</div>
        )}
        <section className="mt-8" data-testid="signup-to-play-by-game">
          <div className="mb-4">
            <h3 className="text-base font-semibold">First-game activation by game and mode</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Each row shows the earliest post-signup start and completion for that game mode across the selected signup dates. Counts use all registered accounts in the range as the denominator and stay product-wide when game filters are selected.
            </p>
          </div>
          {games.length ? (
            <table className="w-full min-w-[1500px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th rowSpan={2} className="px-2 py-3 font-medium">Game</th>
                  <th rowSpan={2} className="px-2 py-3 font-medium">Mode</th>
                  <th rowSpan={2} className="px-2 py-3 text-right font-medium">Accounts</th>
                  <th colSpan={6} className="px-2 py-3 text-center font-medium">First start in game</th>
                  <th colSpan={6} className="px-2 py-3 text-center font-medium">First completion in game</th>
                </tr>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  {["Same session", "Later ≤1 day", "Later ≤7 days", "Later ≤14 days", "Later ≤30 days", "Median time", "Same session", "Later ≤1 day", "Later ≤7 days", "Later ≤14 days", "Later ≤30 days", "Median time"].map((label, index) => (
                    <th key={`${label}-${index}`} className="px-2 py-2 text-right font-medium">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {games.map((game) => (
                  <tr key={`${game.gameSlug}-${game.gameMode}`} className="border-b last:border-0">
                    <td className="px-2 py-3 font-medium">{game.gameSlug}</td>
                    <td className="px-2 py-3">{game.gameMode}</td>
                    <td className="px-2 py-3 text-right tabular-nums">
                      <AnalyticsCount value={game.registeredUsers} label={`${game.gameSlug} ${game.gameMode} signup cohort accounts`} />
                    </td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameStartSameSession} cohort={game} label={`${game.gameSlug} ${game.gameMode} first start in signup session`} /></td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameStartLaterSessionWithin1Day} cohort={game} label={`${game.gameSlug} ${game.gameMode} first start in a later session within one day`} /></td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameStartLaterSessionWithin7Days} cohort={game} label={`${game.gameSlug} ${game.gameMode} first start in a later session within seven days`} /></td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameStartLaterSessionWithin14Days} cohort={game} label={`${game.gameSlug} ${game.gameMode} first start in a later session within fourteen days`} /></td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameStartLaterSessionWithin30Days} cohort={game} label={`${game.gameSlug} ${game.gameMode} first start in a later session within thirty days`} /></td>
                    <td className="px-2 py-3 text-right tabular-nums">{formatMedianMinutes(game.medianMinutesToFirstGameStart)}</td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameCompletionSameSession} cohort={game} label={`${game.gameSlug} ${game.gameMode} first completion in signup session`} /></td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameCompletionLaterSessionWithin1Day} cohort={game} label={`${game.gameSlug} ${game.gameMode} first completion in a later session within one day`} /></td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameCompletionLaterSessionWithin7Days} cohort={game} label={`${game.gameSlug} ${game.gameMode} first completion in a later session within seven days`} /></td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameCompletionLaterSessionWithin14Days} cohort={game} label={`${game.gameSlug} ${game.gameMode} first completion in a later session within fourteen days`} /></td>
                    <td className="px-2 py-3 text-right"><ActivationCell value={game.firstGameCompletionLaterSessionWithin30Days} cohort={game} label={`${game.gameSlug} ${game.gameMode} first completion in a later session within thirty days`} /></td>
                    <td className="px-2 py-3 text-right tabular-nums">{formatMedianMinutes(game.medianMinutesToFirstGameCompletion)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">No registered accounts in this signup range have started or completed a game.</div>
          )}
        </section>
        <section className="mt-8" data-testid="signup-to-play-by-game-mode-cohort">
          <div className="mb-4">
            <h3 className="text-base font-semibold">First-game activation by signup date, game, and mode</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Each row isolates accounts registered on one UTC date. Counts use all registered accounts in that date's cohort as the denominator; timing and maturity rules match the other signup-to-play tables.
            </p>
          </div>
          {gameModeCohorts.length ? (
            <table className="w-full min-w-[1650px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th rowSpan={2} className="px-2 py-3 font-medium">Signup date</th>
                  <th rowSpan={2} className="px-2 py-3 font-medium">Game</th>
                  <th rowSpan={2} className="px-2 py-3 font-medium">Mode</th>
                  <th rowSpan={2} className="px-2 py-3 text-right font-medium">Accounts</th>
                  <th colSpan={6} className="px-2 py-3 text-center font-medium">First start in game</th>
                  <th colSpan={6} className="px-2 py-3 text-center font-medium">First completion in game</th>
                </tr>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  {["Same session", "Later ≤1 day", "Later ≤7 days", "Later ≤14 days", "Later ≤30 days", "Median time", "Same session", "Later ≤1 day", "Later ≤7 days", "Later ≤14 days", "Later ≤30 days", "Median time"].map((label, index) => (
                    <th key={`${label}-${index}`} className="px-2 py-2 text-right font-medium">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {gameModeCohorts.map((cohort) => {
                  const labelPrefix = `${cohort.cohortDate} ${cohort.gameSlug} ${cohort.gameMode}`;
                  return (
                    <tr key={`${cohort.cohortDate}-${cohort.gameSlug}-${cohort.gameMode}`} className="border-b last:border-0">
                      <td className="px-2 py-3 font-medium">{cohort.cohortDate}</td>
                      <td className="px-2 py-3">{cohort.gameSlug}</td>
                      <td className="px-2 py-3">{cohort.gameMode}</td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        <AnalyticsCount value={cohort.registeredUsers} label={`${labelPrefix} signup cohort accounts`} />
                      </td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartSameSession} cohort={cohort} label={`${labelPrefix} first start in signup session`} /></td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartLaterSessionWithin1Day} cohort={cohort} label={`${labelPrefix} first start in a later session within one day`} /></td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartLaterSessionWithin7Days} cohort={cohort} label={`${labelPrefix} first start in a later session within seven days`} /></td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartLaterSessionWithin14Days} cohort={cohort} label={`${labelPrefix} first start in a later session within fourteen days`} /></td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameStartLaterSessionWithin30Days} cohort={cohort} label={`${labelPrefix} first start in a later session within thirty days`} /></td>
                      <td className="px-2 py-3 text-right tabular-nums">{formatMedianMinutes(cohort.medianMinutesToFirstGameStart)}</td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionSameSession} cohort={cohort} label={`${labelPrefix} first completion in signup session`} /></td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionLaterSessionWithin1Day} cohort={cohort} label={`${labelPrefix} first completion in a later session within one day`} /></td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionLaterSessionWithin7Days} cohort={cohort} label={`${labelPrefix} first completion in a later session within seven days`} /></td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionLaterSessionWithin14Days} cohort={cohort} label={`${labelPrefix} first completion in a later session within fourteen days`} /></td>
                      <td className="px-2 py-3 text-right"><ActivationCell value={cohort.firstGameCompletionLaterSessionWithin30Days} cohort={cohort} label={`${labelPrefix} first completion in a later session within thirty days`} /></td>
                      <td className="px-2 py-3 text-right tabular-nums">{formatMedianMinutes(cohort.medianMinutesToFirstGameCompletion)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">No registered accounts in this signup range have started or completed a game.</div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
