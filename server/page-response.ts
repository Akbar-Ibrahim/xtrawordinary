import type { RequestHandler } from "express";
import { posix } from "node:path";
import type { Game } from "@shared/schema";
import { PAGE_ROUTES } from "@shared/page-routes";
import { EXPLORE_ALIAS, EXPLORE_DIRECTORY, EXPLORE_GAMES } from "@shared/explore-catalogue";
import { storage } from "./storage";

export type GameLookup = (slug: string) => Promise<Game | undefined>;
const routePatterns = [
  ...PAGE_ROUTES, EXPLORE_DIRECTORY.path, ...EXPLORE_GAMES.map((tool) => tool.path),
].map((path) => new RegExp(`^${path.replace(/:[^/]+/g, "[^/]+")}/?$`, "i"));

export function isKnownPage(path: string): boolean {
  return routePatterns.some((pattern) => pattern.test(path));
}

/** Resolve aliases before static middleware can return an uninjected template. */
export const redirectPageAliases: RequestHandler = (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  let pathname: string;
  try {
    pathname = posix.normalize(decodeURIComponent(req.path)).replace(/\/+$/, "") || "/";
  } catch {
    res.status(400).type("text").send("Invalid URL");
    return;
  }
  const destination = pathname === "/index.html" ? "/"
    : pathname === EXPLORE_ALIAS.from ? EXPLORE_ALIAS.to : null;
  if (!destination) return next();
  const query = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
  res.redirect(301, `${destination}${query}`);
};

export type PageResponse = { status: 200 | 404 | 503; game?: Game };

export async function resolvePageResponse(
  path: string,
  getGame: GameLookup = (slug) => storage.getGameBySlug(slug),
): Promise<PageResponse> {
  if (!isKnownPage(path)) return { status: 404 };
  const match = path.match(/^\/game\/([^/]+)\/?$/i);
  if (!match) return { status: 200 };
  try {
    const game = await getGame(decodeURIComponent(match[1]));
    return game ? { status: 200, game } : { status: 404 };
  } catch (error) {
    // A database outage is not evidence that a game does not exist.
    console.error("[SEO] Could not resolve game page:", error);
    return { status: 503 };
  }
}

export function isAssetOrApiPath(path: string): boolean {
  return /^\/(?:api|assets|src|@vite|@id|node_modules)(?:\/|$)/.test(path)
    || /\.[a-z0-9]+$/i.test(path);
}
