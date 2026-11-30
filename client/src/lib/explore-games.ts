import { EXPLORE_GAMES, type ExploreGame } from "@shared/explore-catalogue";

export { EXPLORE_GAMES, type ExploreGame } from "@shared/explore-catalogue";

export function getExploreGame(gameSlug: string): ExploreGame | undefined {
  const slug = gameSlug === "deep-shell-words" ? "shell-words" : gameSlug;
  return EXPLORE_GAMES.find((game) => game.gameSlug === slug);
}
