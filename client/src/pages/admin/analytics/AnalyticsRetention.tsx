import type { AnalyticsRetentionCohort } from "@shared/schema";
import { RetentionCohortTable } from "./RetentionCohortTable";

export function AnalyticsRetention({ cohorts }: { cohorts: AnalyticsRetentionCohort[] }) {
  return (
    <RetentionCohortTable
      testId="visitor-retention"
      title="Visitor retention cohorts"
      description="Share of each visitor cohort returning through any tracked site activity after its first visit. Game/mode filters do not change these cohorts; Day 1, 7, and 30 use UTC calendar days, and a dash marks an incomplete window."
      cohortSizeLabel="Visitors"
      emptyMessage="Visitor retention data needs a little more history."
      cohorts={cohorts.map((cohort) => ({
        cohortDate: cohort.cohortDate,
        cohortSize: cohort.visitors,
        day1: cohort.day1,
        day7: cohort.day7,
        day30: cohort.day30,
      }))}
    />
  );
}
