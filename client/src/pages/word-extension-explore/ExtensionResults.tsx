import { ChevronDown, Plus } from "lucide-react";
import type { WordExtensionExplorePage } from "./api";

function LoadingResults() {
  return (
    <div className="mt-7 space-y-2" role="status" aria-label="Loading word extensions">
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="h-16 animate-pulse rounded-xl bg-muted/70" />
      ))}
      <span className="sr-only">Finding dictionary extensions…</span>
    </div>
  );
}

function EmptyResults({ hasSearched }: { hasSearched: boolean }) {
  return (
    <div className="mt-7 grid min-h-52 place-items-center rounded-xl border border-dashed bg-background/60 px-6 text-center">
      <div className="max-w-sm">
        <span className="mx-auto grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
          <Plus size={19} aria-hidden="true" />
        </span>
        <p className="mt-3 font-medium">{hasSearched ? "No matching extensions found." : "Your extensions start here."}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {hasSearched
            ? "Try a different base word or added-letter amount."
            : "Enter a dictionary word to find longer words that contain all its letters."}
        </p>
      </div>
    </div>
  );
}

export function ExtensionResults({
  pages,
  isLoading,
  hasSearched,
  error,
  hasMore,
  isLoadingMore,
  onRetry,
  onLoadMore,
}: {
  pages: WordExtensionExplorePage[];
  isLoading: boolean;
  hasSearched: boolean;
  error: string | null;
  hasMore: boolean;
  isLoadingMore: boolean;
  onRetry: () => void;
  onLoadMore: () => void;
}) {
  const items = pages.flatMap((page) => page.items);
  const firstPage = pages[0];
  const preview = pages.some((page) => page.source === "preview");

  return (
    <section
      className="min-w-0 rounded-2xl border bg-card p-5 shadow-sm sm:p-7"
      aria-labelledby="word-extension-results-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Letter-count matches</p>
          <h2 id="word-extension-results-title" className="mt-2 text-2xl font-semibold tracking-tight">
            Longer words
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Dictionary words that keep every base letter and add the selected number.
          </p>
        </div>
        {items.length > 0 && (
          <span className="rounded-full bg-muted px-3 py-1 font-mono text-xs font-medium text-muted-foreground">
            {items.length} loaded
          </span>
        )}
      </div>

      {firstPage && (
        <div className="mt-5 flex flex-wrap items-center gap-2" aria-label={`Base word: ${firstPage.baseWord}`}>
          <span className="rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs font-semibold tracking-wide">
            {firstPage.baseWord}
          </span>
          <span className="text-xs text-muted-foreground">
            {firstPage.lettersToAdd === null
              ? "any positive increase"
              : `add ${firstPage.lettersToAdd} ${firstPage.lettersToAdd === 1 ? "letter" : "letters"}`}
          </span>
        </div>
      )}

      {preview && (
        <p className="mt-4 rounded-lg bg-muted/70 p-3 text-sm text-muted-foreground" role="note">
          Preview results use a limited local word list. Full dictionary results are available when the word database is connected.
        </p>
      )}

      {isLoading ? (
        <LoadingResults />
      ) : error && items.length === 0 ? (
        <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-5" role="alert">
          <p className="font-medium">{error}</p>
          <button type="button" className="mt-2 text-sm font-semibold text-primary underline underline-offset-4" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyResults hasSearched={hasSearched} />
      ) : (
        <div className="mt-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm" role="alert">
              More matches could not be loaded: {error}
              <button type="button" className="ml-2 font-semibold text-primary underline underline-offset-4" onClick={onRetry}>
                Retry
              </button>
            </div>
          )}
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {items.map(({ word, lettersAdded }) => (
              <li
                key={word}
                className="flex min-h-16 items-center justify-between gap-4 rounded-xl border bg-background px-4 py-3"
              >
                <span className="font-mono text-lg font-semibold tracking-[0.12em]">{word}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {word.length} letters · +{lettersAdded}
                </span>
              </li>
            ))}
          </ul>
          {hasMore && (
            <button
              type="button"
              className="mx-auto flex min-h-10 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-60"
              disabled={isLoadingMore}
              onClick={onLoadMore}
            >
              {isLoadingMore ? "Loading more matches…" : <>Load more matches <ChevronDown size={16} aria-hidden="true" /></>}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
