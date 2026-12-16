import type { Game } from "@shared/schema";

export const MOBILE_GAME_SLUGS = [
  "letter-hunt",
  "letter-dodge",
  "ladder-rush",
  "ladder-rush-double",
  "letter-frequency",
  "word-fusion",
  "word-split",
  "word-stack",
  "word-extension",
  "shell-words",
  "deep-shell-words",
  "progressive-reveal",
  "no-repeats",
  "letter-balance",
  "letter-position",
  "word-chain",
  "word-length",
  "word-roots",
  "definition-match",
] as const;

export type MobileGameCatalogEntry = Pick<
  Game,
  | "slug"
  | "name"
  | "description"
  | "longDescription"
  | "rules"
  | "difficulty"
  | "estimatedTime"
  | "icon"
  | "color"
  | "hasSurvival"
  | "modes"
  | "timeLimitSeconds"
  | "wordTarget"
  | "livesCount"
  | "ogImage"
>;

export function buildMobileGameCatalog(games: Game[]): MobileGameCatalogEntry[] {
  const gamesBySlug = new Map(games.map((game) => [game.slug, game]));

  return MOBILE_GAME_SLUGS.flatMap((slug) => {
    const game = gamesBySlug.get(slug);
    if (!game || game.isActive === false) return [];

    const {
      slug: gameSlug,
      name,
      description,
      longDescription,
      rules,
      difficulty,
      estimatedTime,
      icon,
      color,
      hasSurvival,
      modes,
      timeLimitSeconds,
      wordTarget,
      livesCount,
      ogImage,
    } = game;

    return [{
      slug: gameSlug,
      name,
      description,
      longDescription,
      rules,
      difficulty,
      estimatedTime,
      icon,
      color,
      ...(hasSurvival !== undefined ? { hasSurvival } : {}),
      ...(modes !== undefined ? { modes } : {}),
      ...(timeLimitSeconds !== undefined ? { timeLimitSeconds } : {}),
      ...(gameSlug !== "no-repeats" && wordTarget !== undefined ? { wordTarget } : {}),
      ...(livesCount !== undefined ? { livesCount } : {}),
      ...(ogImage !== undefined ? { ogImage } : {}),
    }];
  });
}
