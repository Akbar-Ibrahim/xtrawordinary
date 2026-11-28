import type { AnalyticsFunnelReport } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { AnalyticsCount } from "./AnalyticsCount";

interface FunnelStage {
  label: string;
  value: number;
  rate: number;
}

function FunnelStageRow({ stage, index }: { stage: FunnelStage; index: number }) {
  return (
    <div className="relative">
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="font-medium">{stage.label}</span>
        <span className="tabular-nums text-muted-foreground">
          <AnalyticsCount value={stage.value} label={stage.label} />
          <span className="ml-1 text-xs">({stage.rate.toFixed(1)}%)</span>
        </span>
      </div>
      <Progress
        value={Math.min(100, stage.rate)}
        className={`h-2 ${index === 0 ? "[&>div]:bg-primary" : "[&>div]:bg-[#81b29a]"}`}
      />
    </div>
  );
}

export function AnalyticsFunnel({ funnel }: { funnel: AnalyticsFunnelReport }) {
  const stages = [
    ["Visitors", funnel.visitors, 100],
    ["Started a game", funnel.gameStarters, funnel.visitorToGameStartRate],
    ["Completed a game", funnel.gameCompleters, funnel.gameStartToCompletionRate],
    ["Registered", funnel.registrations, funnel.visitorToRegistrationRate],
    ["Played after registering", funnel.postRegistrationPlayers, funnel.registrationToPlayRate],
  ] as const;

  return (
    <Card>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Journey</p>
        <CardTitle className="text-xl">Activation funnel</CardTitle>
        <p className="text-sm text-muted-foreground">
          Visitors and registrations are sitewide. Game starts, completions, and post-registration play follow the selected game/mode. Rates compare those stages against the relevant sitewide or game-filtered denominator.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {stages.map(([label, value, rate], index) => (
          <FunnelStageRow key={label} stage={{ label, value, rate }} index={index} />
        ))}
      </CardContent>
    </Card>
  );
}