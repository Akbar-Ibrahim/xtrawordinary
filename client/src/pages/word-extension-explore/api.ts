import type { WordExtensionExplorePage } from "@shared/word-extension-explore";

export type { WordExtensionExplorePage } from "@shared/word-extension-explore";

export class WordExtensionExploreRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WordExtensionExploreRequestError";
  }
}

export async function fetchWordExtensionExplorePage(
  word: string,
  lettersToAdd: number | null,
  cursor?: string,
): Promise<WordExtensionExplorePage> {
  const params = new URLSearchParams({ word });
  if (lettersToAdd !== null) params.set("lettersToAdd", String(lettersToAdd));
  if (cursor) params.set("cursor", cursor);

  const response = await fetch(`/api/explore/word-extension/matches?${params.toString()}`, {
    credentials: "include",
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new WordExtensionExploreRequestError(
      typeof body.message === "string" ? body.message : "Could not load Word Extension matches.",
    );
  }
  return body as WordExtensionExplorePage;
}
