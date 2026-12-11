import { wordDictionary } from "../game-data";
import type { WordExtensionExploreSource } from "./word-extension-explore-types";
import { WordExtensionExploreWordNotFoundError } from "./word-extension-explore-types";
import {
  createWordExtensionExplorePage,
  normalizeWordExtensionBaseWord,
  validateWordExtensionBaseWord,
} from "./word-extension-explore-utils";

const PREVIEW_DICTIONARY = [...new Set(wordDictionary.map(normalizeWordExtensionBaseWord))];
const PREVIEW_DICTIONARY_SET = new Set(PREVIEW_DICTIONARY);

export const wordExtensionExploreMemorySource: WordExtensionExploreSource = {
  async search(baseWordInput, lettersToAdd, limit, cursor) {
    const baseWord = normalizeWordExtensionBaseWord(baseWordInput);
    validateWordExtensionBaseWord(baseWord);
    if (!PREVIEW_DICTIONARY_SET.has(baseWord)) {
      throw new WordExtensionExploreWordNotFoundError(baseWord);
    }

    return createWordExtensionExplorePage(
      baseWord,
      lettersToAdd,
      PREVIEW_DICTIONARY,
      limit,
      cursor,
      "preview",
    );
  },
};
