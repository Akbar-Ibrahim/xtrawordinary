import { useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowLeft, Plus } from "lucide-react";
import { PageSEO } from "@/components/page-seo";
import {
  WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH,
  WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH,
} from "@shared/word-extension-explore";
import { ExtensionResults } from "./ExtensionResults";
import { ExtensionSearchForm } from "./ExtensionSearchForm";
import { fetchWordExtensionExplorePage, WordExtensionExploreRequestError } from "./api";

export default function WordExtensionExplore() {
  const [word, setWord] = useState("");
  const [lettersToAdd, setLettersToAdd] = useState("");
  const [submitted, setSubmitted] = useState<{ word: string; lettersToAdd: number | null } | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [searchVersion, setSearchVersion] = useState(0);

  const query = useInfiniteQuery({
    queryKey: ["/api/explore/word-extension/matches", submitted, searchVersion],
    queryFn: ({ pageParam }) => fetchWordExtensionExplorePage(
      submitted!.word,
      submitted!.lettersToAdd,
      typeof pageParam === "string" ? pageParam : undefined,
    ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.page.hasMore ? lastPage.page.nextCursor ?? undefined : undefined,
    enabled: submitted !== null,
    retry: 1,
  });

  function submitSearch() {
    const normalizedWord = word.trim().toUpperCase();
    if (
      normalizedWord.length < WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH
      || normalizedWord.length > WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH
      || !/^[A-Z]+$/.test(normalizedWord)
    ) {
      setValidationError(
        `Enter a word using ${WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH}–${WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH} letters A–Z.`,
      );
      return;
    }

    const amountText = lettersToAdd.trim();
    let amount: number | null = null;
    if (amountText) {
      const parsedAmount = Number(amountText);
      if (
        !/^\d+$/.test(amountText)
        || !Number.isSafeInteger(parsedAmount)
        || parsedAmount < 1
        || !Number.isSafeInteger(normalizedWord.length + parsedAmount)
      ) {
        setValidationError("Enter a positive whole number of added letters.");
        return;
      }
      amount = parsedAmount;
    }

    setValidationError(null);
    setSubmitted({ word: normalizedWord, lettersToAdd: amount });
    setSearchVersion((version) => version + 1);
  }

  const pages = useMemo(() => query.data?.pages ?? [], [query.data?.pages]);
  const requestError = query.error instanceof WordExtensionExploreRequestError
    ? query.error.message
    : query.isError ? "Word Extension matches could not be loaded. Check your connection and try again." : null;

  function retry() {
    if (query.hasNextPage && query.isFetchNextPageError) {
      void query.fetchNextPage();
    } else {
      void query.refetch();
    }
  }

  return (
    <div className="container mx-auto min-w-0 max-w-7xl px-4 py-8 sm:py-10">
      <PageSEO
        title="Explore Word Extension"
        description="Find dictionary words containing all the letters in a base word, with any number of added letters."
        path="/explore/word-extension"
      />
      <Link
        href="/game/word-extension"
        className="mb-7 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to Word Extension
      </Link>

      <header className="max-w-3xl">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          <Plus size={15} aria-hidden="true" /> Word Extension · Explore
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">What can your word grow into?</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Enter a dictionary word to find longer words that keep every letter and add more. Choose an exact increase or leave it blank for any increase. Letter order can change, and repeated letters still count.
        </p>
      </header>

      <div className="mt-8 grid min-w-0 gap-5 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
        <div className="space-y-3">
          <ExtensionSearchForm
            word={word}
            lettersToAdd={lettersToAdd}
            isSearching={query.isFetching && pages.length === 0}
            onWordChange={(nextWord) => {
              setWord(nextWord);
              setValidationError(null);
            }}
            onLettersToAddChange={(nextAmount) => {
              setLettersToAdd(nextAmount);
              setValidationError(null);
            }}
            onSubmit={submitSearch}
          />
          {validationError && <p className="px-1 text-sm text-destructive" role="alert">{validationError}</p>}
        </div>

        <ExtensionResults
          pages={pages}
          isLoading={query.isLoading || (query.isFetching && pages.length === 0)}
          hasSearched={submitted !== null}
          error={requestError}
          hasMore={Boolean(query.hasNextPage)}
          isLoadingMore={query.isFetchingNextPage}
          onRetry={retry}
          onLoadMore={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
        />
      </div>
    </div>
  );
}
