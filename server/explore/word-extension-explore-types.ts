import type {
  WordExtensionExploreAddedLetters,
  WordExtensionExplorePage,
} from "@shared/word-extension-explore";

export type { WordExtensionExplorePage } from "@shared/word-extension-explore";

export interface WordExtensionExploreSource {
  search(
    baseWord: string,
    lettersToAdd: WordExtensionExploreAddedLetters | null,
    limit: number,
    cursor?: string,
  ): Promise<WordExtensionExplorePage>;
}

export class WordExtensionExploreWordNotFoundError extends Error {
  constructor(readonly word: string) {
    super(`Word Extension base word was not found: ${word}`);
    this.name = "WordExtensionExploreWordNotFoundError";
  }
}

export class WordExtensionExploreLetterDataMissingError extends Error {
  constructor(readonly word: string) {
    super(`Letter-frequency data is missing or incomplete for ${word}`);
    this.name = "WordExtensionExploreLetterDataMissingError";
  }
}
