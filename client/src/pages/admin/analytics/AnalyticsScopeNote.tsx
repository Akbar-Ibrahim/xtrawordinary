export function AnalyticsScopeNote() {
  return (
    <aside
      aria-label="How analytics filters work"
      className="rounded-lg border border-border/70 bg-muted/30 px-4 py-3 text-sm text-muted-foreground"
      data-testid="analytics-filter-scope"
    >
      <p>
        <strong className="text-foreground">Date range:</strong> selects the activity dates and cohort signup dates. Retention and activation follow-up windows can extend up to 30 days beyond the selected end date.
      </p>
      <p className="mt-1">
        <strong className="text-foreground">Game and mode:</strong> narrow game starts, completions, and game breakdowns. Visitors, sessions, registrations, and retention/signup cohorts remain sitewide.
      </p>
      <p className="mt-1">
        <strong className="text-foreground">Funnel:</strong> game stages use the selected game/mode, while visitor and registration stages use sitewide totals.
      </p>
    </aside>
  );
}
