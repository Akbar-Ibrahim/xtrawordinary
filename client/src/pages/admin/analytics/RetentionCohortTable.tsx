import { AnalyticsCount } from "./AnalyticsCount";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface RetentionCohortRow {
  cohortDate: string;
  cohortSize: number;
  day1: number | null;
  day7: number | null;
  day30: number | null;
}

interface RetentionCohortTableProps {
  testId: string;
  title: string;
  description: string;
  cohortSizeLabel: string;
  emptyMessage: string;
  cohorts: RetentionCohortRow[];
}

function retentionRate(retained: number, cohortSize: number): number {
  return cohortSize > 0 ? Math.round((retained / cohortSize) * 100) : 0;
}

function rateClass(rate: number): string {
  if (rate >= 40) return "bg-[#81b29a] text-[#20352a]";
  if (rate >= 20) return "bg-[#f2cc8f] text-[#4c3920]";
  return "bg-[#f4e9df] text-[#8c513d]";
}

function RetentionCell({
  retained,
  cohort,
  day,
}: {
  retained: number | null;
  cohort: RetentionCohortRow;
  day: 1 | 7 | 30;
}) {
  if (retained === null) {
    return <span className="inline-block min-w-[72px] rounded bg-muted/40 px-2 py-1 text-center text-muted-foreground">—</span>;
  }

  const rate = retentionRate(retained, cohort.cohortSize);
  return (
    <span className={`inline-flex min-w-[90px] items-center justify-center gap-1 rounded px-2 py-1 tabular-nums ${rateClass(rate)}`}>
      <AnalyticsCount
        value={retained}
        label={`${cohort.cohortDate} cohort day ${day} returning accounts`}
      />
      <span aria-label={`${rate} percent of cohort`}>
        / {cohort.cohortSize} · {rate}%
      </span>
    </span>
  );
}

export function RetentionCohortTable({
  testId,
  title,
  description,
  cohortSizeLabel,
  emptyMessage,
  cohorts,
}: RetentionCohortTableProps) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Stickiness</p>
        <CardTitle className="text-xl">{title}</CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {cohorts.length ? (
          <table className="w-full min-w-[620px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-3 font-medium">Cohort date</th>
                <th className="px-2 py-3 text-right font-medium">{cohortSizeLabel}</th>
                <th className="px-2 py-3 text-right font-medium">Day 1</th>
                <th className="px-2 py-3 text-right font-medium">Day 7</th>
                <th className="px-2 py-3 text-right font-medium">Day 30</th>
              </tr>
            </thead>
            <tbody>
              {cohorts.map((cohort) => (
                <tr key={cohort.cohortDate} className="border-b last:border-0">
                  <td className="px-2 py-3 font-medium">{cohort.cohortDate}</td>
                  <td className="px-2 py-3 text-right tabular-nums">
                    <AnalyticsCount
                      value={cohort.cohortSize}
                      label={`${cohort.cohortDate} cohort ${cohortSizeLabel.toLowerCase()}`}
                    />
                  </td>
                  {[1, 7, 30].map((day) => (
                    <td key={day} className="px-2 py-2 text-right">
                      <RetentionCell
                        retained={cohort[`day${day}` as "day1" | "day7" | "day30"]}
                        cohort={cohort}
                        day={day as 1 | 7 | 30}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</div>
        )}
      </CardContent>
    </Card>
  );
}
