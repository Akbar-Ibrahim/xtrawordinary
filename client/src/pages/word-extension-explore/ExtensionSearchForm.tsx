import { ExploreIconButton } from "@/components/explore/ExploreIconButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH,
  WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH,
} from "@shared/word-extension-explore";

export function ExtensionSearchForm({
  word,
  lettersToAdd,
  isSearching,
  onWordChange,
  onLettersToAddChange,
  onSubmit,
}: {
  word: string;
  lettersToAdd: string;
  isSearching: boolean;
  onWordChange: (word: string) => void;
  onLettersToAddChange: (lettersToAdd: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Find word extensions</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Start with a dictionary word and choose how many letters to add.
        </p>
      </div>

      <div>
        <Label htmlFor="word-extension-base">Base word</Label>
        <Input
          id="word-extension-base"
          autoComplete="off"
          autoCapitalize="characters"
          className="mt-1.5 uppercase"
          maxLength={WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH}
          minLength={WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH}
          placeholder="e.g. CARE"
          value={word}
          onChange={(event) => onWordChange(event.target.value)}
        />
      </div>

      <div>
        <Label htmlFor="word-extension-additions">Letters to add</Label>
        <Input
          id="word-extension-additions"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          className="mt-1.5"
          placeholder="Any amount"
          value={lettersToAdd}
          onChange={(event) => {
            const nextValue = event.target.value;
            if (/^\d*$/.test(nextValue)) onLettersToAddChange(nextValue);
          }}
        />
        <p className="mt-1.5 text-xs text-muted-foreground">
          Leave blank for any increase, or enter a positive whole number.
        </p>
      </div>

      <p className="rounded-lg bg-muted/70 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
        Every letter in the base word must appear in the result, including repeated letters. Letter order can change.
      </p>

      <div className="flex justify-center">
        <ExploreIconButton
          type="submit"
          disabled={isSearching}
          label="Find Word Extension matches"
          isLoading={isSearching}
        />
      </div>
    </form>
  );
}
