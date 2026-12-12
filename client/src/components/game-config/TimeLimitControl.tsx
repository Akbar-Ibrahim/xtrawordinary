import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { minutesToTimeLimitSeconds } from "@shared/time-limit";

const QUICK_TIME_OPTIONS = [60, 90, 120, 180, 300] as const;

interface TimeLimitControlProps {
  valueSeconds?: number;
  defaultValueSeconds: number;
  onChange: (seconds: number) => void;
  onValidityChange?: (isValid: boolean) => void;
  label?: string;
  testId: string;
}

function getInitialCustomMinutes(seconds: number): string {
  if (
    !QUICK_TIME_OPTIONS.includes(seconds as (typeof QUICK_TIME_OPTIONS)[number]) &&
    seconds % 60 === 0
  ) {
    return String(seconds / 60);
  }
  return "5";
}

export function TimeLimitControl({
  valueSeconds,
  defaultValueSeconds,
  onChange,
  onValidityChange,
  label = "Time limit",
  testId,
}: TimeLimitControlProps) {
  const effectiveSeconds = valueSeconds ?? defaultValueSeconds;
  const startsCustom = !QUICK_TIME_OPTIONS.includes(effectiveSeconds as (typeof QUICK_TIME_OPTIONS)[number]);
  const [customMode, setCustomMode] = useState(startsCustom);
  const [customMinutes, setCustomMinutes] = useState(() => getInitialCustomMinutes(effectiveSeconds));
  const [customError, setCustomError] = useState("");

  const chooseQuickTime = (seconds: number) => {
    setCustomMode(false);
    setCustomError("");
    onValidityChange?.(true);
    onChange(seconds);
  };

  const chooseCustomTime = () => {
    const minutes = getInitialCustomMinutes(effectiveSeconds);
    const seconds = minutesToTimeLimitSeconds(Number(minutes));
    setCustomMode(true);
    setCustomMinutes(minutes);
    setCustomError("");
    onValidityChange?.(true);
    if (seconds !== undefined) onChange(seconds);
  };

  const updateCustomMinutes = (rawValue: string) => {
    setCustomMinutes(rawValue);
    if (!/^\d+$/.test(rawValue)) {
      setCustomError("Enter a positive whole number of minutes.");
      onValidityChange?.(false);
      return;
    }

    const seconds = minutesToTimeLimitSeconds(Number(rawValue));
    if (seconds === undefined) {
      setCustomError("This number is too large for the timer to represent.");
      onValidityChange?.(false);
      return;
    }

    setCustomError("");
    onValidityChange?.(true);
    onChange(seconds);
  };

  const inputId = `${testId}-custom-minutes`;
  const errorId = `${inputId}-error`;

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <div className="flex flex-wrap gap-1">
        {QUICK_TIME_OPTIONS.map((seconds) => (
          <Button
            key={seconds}
            type="button"
            size="sm"
            variant={!customMode && effectiveSeconds === seconds ? "default" : "outline"}
            onClick={() => chooseQuickTime(seconds)}
            data-testid={`${testId}-${seconds}`}
          >
            {`${seconds / 60} min`}
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant={customMode ? "default" : "outline"}
          onClick={chooseCustomTime}
          data-testid={`${testId}-custom`}
        >
          Custom
        </Button>
      </div>
      {customMode && (
        <div className="max-w-40 space-y-1">
          <label htmlFor={inputId} className="text-xs text-muted-foreground">Minutes</label>
          <Input
            id={inputId}
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={customMinutes}
            onChange={(event) => updateCustomMinutes(event.target.value)}
            aria-invalid={Boolean(customError)}
            aria-describedby={customError ? errorId : undefined}
            data-testid={inputId}
          />
          {customError && (
            <p id={errorId} className="text-xs text-destructive" role="alert">
              {customError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
