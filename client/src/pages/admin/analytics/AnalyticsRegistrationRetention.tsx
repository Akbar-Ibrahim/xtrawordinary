import type { AnalyticsRegistrationRetentionCohort } from "@shared/schema";
import { RetentionCohortTable } from "./RetentionCohortTable";

export function AnalyticsRegistrationRetention({
  cohorts,
}: {
  cohorts: AnalyticsRegistrationRetentionCohort[];
}) {
  return (
    <RetentionCohortTable
      testId="registration-retention"
      title="Registration retention cohorts"
      description="Registered accounts with tracked activity anywhere in the app on UTC calendar days 1, 7, and 30 after signup. Game filters do not change these totals; a dash means the window is not complete."
      cohortSizeLabel="Registered accounts"
      emptyMessage="Registration retention data needs a little more history."
      cohorts={cohorts.map((cohort) => ({
        cohortDate: cohort.cohortDate,
        cohortSize: cohort.registeredUsers,
        day1: cohort.day1,
        day7: cohort.day7,
        day30: cohort.day30,
      }))}
    />
  );
}
