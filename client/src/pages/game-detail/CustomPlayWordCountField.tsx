import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { parseCustomPlayWordCount } from "./custom-play-word-count";

interface CustomPlayWordCountFieldProps {
  label: string;
  testId: string;
  value?: number;
  onValueChange: (value: number | undefined) => void;
  onValidityChange: (isValid: boolean) => void;
}

export function CustomPlayWordCountField({
  label,
  testId,
  value,
  onValueChange,
  onValidityChange,
}: CustomPlayWordCountFieldProps) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  const [isValid, setIsValid] = useState(true);
  const helpId = `${testId}-help`;

  useEffect(() => {
    setDraft(value === undefined ? "" : String(value));
  }, [value]);

  const handleChange = (rawValue: string) => {
    setDraft(rawValue);
    const parsed = parseCustomPlayWordCount(rawValue);
    setIsValid(parsed.isValid);
    onValidityChange(parsed.isValid);
    if (parsed.isValid) onValueChange(parsed.value);
  };

  return (
    <div>
      <label htmlFor={testId} className="text-sm font-medium">{label}</label>
      <Input
        id={testId}
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        placeholder="Any amount"
        className="mt-1 h-8 text-sm w-32"
        data-testid={testId}
        aria-invalid={!isValid}
        aria-describedby={helpId}
        value={draft}
        onChange={(event) => handleChange(event.target.value)}
      />
      <p id={helpId} className={`mt-1 text-xs ${isValid ? "text-muted-foreground" : "text-destructive"}`}>
        {isValid
          ? "Leave blank for any amount; the time limit still applies."
          : "Enter a positive whole number, or leave blank for any amount."}
      </p>
    </div>
  );
}
