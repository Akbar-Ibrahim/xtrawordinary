import { isMySQLStorageEnabled } from "../storage-config";
import type { WordExtensionExploreSource } from "./word-extension-explore-types";
import { wordExtensionExploreMemorySource } from "./word-extension-explore-memory";

export async function withWordExtensionExploreSource<T>(
  callback: (source: WordExtensionExploreSource) => Promise<T>,
): Promise<T> {
  if (!isMySQLStorageEnabled()) return callback(wordExtensionExploreMemorySource);

  const [{ db }, { createMySqlWordExtensionExploreSource }] = await Promise.all([
    import("../db"),
    import("../mysql/explore-word-extension"),
  ]);
  return callback(createMySqlWordExtensionExploreSource(db));
}
