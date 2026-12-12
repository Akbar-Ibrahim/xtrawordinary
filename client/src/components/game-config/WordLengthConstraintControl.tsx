import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import type { GameConfigProps } from "./types";
import type {
  WordLengthConstraintDraft,
  WordLengthConstraintGameSlug,
  WordLengthConstraintMode,
} from "@shared/word-length-constraint";
import {
  getWordLengthConstraintError,
  getWordLengthConstraintMinimumLength,
} from "@shared/word-length-constraint";

interface Props extends Pick<GameConfigProps, "params" | "setParams" | "dialogType"> {
  gameSlug: WordLengthConstraintGameSlug;
  minimumAllowedLength?: number;
}

const MODES: Array<{ value: WordLengthConstraintMode | "any"; label: string }> = [
  { value: "any", label: "Any Length" },
  { value: "exact", label: "Exact Length" },
  { value: "minimum", label: "Minimum Length" },
  { value: "maximum", label: "Maximum Length" },
  { value: "range", label: "Length Range" },
];

export function WordLengthConstraintControl({
  params,
  setParams,
  dialogType,
  gameSlug,
  minimumAllowedLength,
}: Props) {
  const minimumAllowed = minimumAllowedLength ?? getWordLengthConstraintMinimumLength(gameSlug);
  const constraint = params.wordLengthConstraint as WordLengthConstraintDraft | undefined;
  const mode = constraint?.mode ?? "any";
  const testPrefix = `${dialogType}-${gameSlug}-word-length`;

  const setMode = (nextMode: string) => {
    if (nextMode === "any") {
      setParams((current) => {
        const next = { ...current };
        delete next.wordLengthConstraint;
        return next;
      });
      return;
    }
    setParams((current) => ({
      ...current,
      wordLengthConstraint: { mode: nextMode as WordLengthConstraintMode },
    }));
  };

  const setLength = (field: "length" | "minLength" | "maxLength", rawValue: string) => {
    const digits = rawValue.replace(/\D/g, "");
    const numberValue = digits ? Number(digits) : undefined;
    const safeValue = numberValue !== undefined && Number.isSafeInteger(numberValue)
      ? numberValue
      : undefined;

    setParams((current) => {
      if (mode === "any") return current;
      const previous = (current.wordLengthConstraint ?? { mode }) as WordLengthConstraintDraft;
      const next: WordLengthConstraintDraft = { ...previous, mode };

      if (safeValue === undefined) {
        delete next[field];
      } else {
        next[field] = safeValue;
      }

      if (mode === "range" && field === "minLength" && safeValue !== undefined) {
        if (next.maxLength === undefined || next.maxLength <= safeValue) {
          next.maxLength = safeValue + 1;
        }
      }

      return { ...current, wordLengthConstraint: next };
    });
  };

  const input = (
    field: "length" | "minLength" | "maxLength",
    label: string,
    value: number | undefined,
    options: { disabled?: boolean; min?: number } = {},
  ) => (
    <div className="space-y-1">
      <label htmlFor={`${testPrefix}-${field}`} className="text-xs font-medium">{label}</label>
      <Input
        id={`${testPrefix}-${field}`}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        className="h-9 w-28"
        value={value ?? ""}
        disabled={options.disabled}
        placeholder={String(options.min ?? minimumAllowed)}
        aria-label={`${label}, in letters`}
        data-testid={`input-${testPrefix}-${field}`}
        onChange={(event) => setLength(field, event.currentTarget.value)}
      />
    </div>
  );

  return (
    <div className="space-y-2">
      <div>
        <label htmlFor={`select-${testPrefix}-mode`} className="text-sm font-medium">Word Length</label>
        <Select value={mode} onValueChange={setMode}>
          <SelectTrigger id={`select-${testPrefix}-mode`} className="mt-1" data-testid={`select-${testPrefix}-mode`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODES.map((item) => (
              <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {mode === "exact" && input("length", "Exact length", constraint?.length, { min: minimumAllowed })}
      {mode === "minimum" && input("minLength", "Minimum length", constraint?.minLength, { min: minimumAllowed })}
      {mode === "maximum" && input("maxLength", "Maximum length", constraint?.maxLength, { min: minimumAllowed })}
      {mode === "range" && (
        <div className="flex flex-wrap gap-3">
          {input("minLength", "Minimum length", constraint?.minLength, { min: minimumAllowed })}
          {input("maxLength", "Maximum length", constraint?.maxLength, {
            disabled: constraint?.minLength === undefined,
            min: constraint?.minLength === undefined ? undefined : constraint.minLength + 1,
          })}
        </div>
      )}
      {mode !== "any" && getWordLengthConstraintError(constraint, minimumAllowed) && (
        <p className="text-xs text-destructive" role="alert" data-testid={`text-${testPrefix}-error`}>
          {getWordLengthConstraintError(constraint, minimumAllowed)}
        </p>
      )}
      {gameSlug === "letter-dodge" && mode !== "any" && (
        <p className="text-xs text-muted-foreground">Letter Dodge already requires words to be at least 4 letters.</p>
      )}
      {gameSlug === "letter-position" && minimumAllowed > 1 && (
        <p className="text-xs text-muted-foreground">
          Position {minimumAllowed} requires at least {minimumAllowed} letters. Length settings cannot go below this.
        </p>
      )}
    </div>
  );
}
