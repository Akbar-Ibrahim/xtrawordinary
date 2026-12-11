export const WORD_EXTENSION_EXPLORE_MIN_BASE_LENGTH = 1;
export const WORD_EXTENSION_EXPLORE_MAX_BASE_LENGTH = 40;
export const WORD_EXTENSION_EXPLORE_MIN_ADDED_LETTERS = 1;
export const WORD_EXTENSION_EXPLORE_DEFAULT_PAGE_SIZE = 50;
export const WORD_EXTENSION_EXPLORE_MAX_PAGE_SIZE = 100;

export type WordExtensionExploreAddedLetters = number;

export interface WordExtensionExploreItem {
  word: string;
  lettersAdded: WordExtensionExploreAddedLetters;
}

export interface WordExtensionExplorePage {
  baseWord: string;
  lettersToAdd: WordExtensionExploreAddedLetters | null;
  items: WordExtensionExploreItem[];
  page: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
  source: "preview" | "database";
}
