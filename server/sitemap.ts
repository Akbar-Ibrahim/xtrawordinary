import type { Express } from "express";
import { EXPLORE_DIRECTORY, EXPLORE_GAMES } from "@shared/explore-catalogue";
import { gamesData } from "./game-data";
import { SITE_BASE_URL } from "./seo";

const PUBLIC_PATHS = [
  "/", "/daily", "/leaderboard", "/duels", "/duels/leaderboard", "/word-wars",
  "/guild-wars", "/about", "/pricing", "/contact", "/groups/browse", "/privacy", "/terms",
];

export function buildSitemap(): string {
  const paths = new Set([
    ...PUBLIC_PATHS, EXPLORE_DIRECTORY.path,
    ...EXPLORE_GAMES.map((tool) => tool.path),
    ...gamesData.map((game) => `/game/${game.slug}`),
  ]);
  const entries = [...paths].map((path) => [
    "  <url>",
    `    <loc>${SITE_BASE_URL}${path}</loc>`,
    `    <changefreq>${path === "/daily" ? "daily" : "weekly"}</changefreq>`,
    `    <priority>${path === "/" ? "1.0" : path.startsWith("/game/") ? "0.9" : "0.7"}</priority>`,
    "  </url>",
  ].join("\n"));
  // Do not claim every page changed today; no reliable modification dates exist.
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
  ].join("\n");
}

export function registerSitemapRoute(app: Express): void {
  app.get("/sitemap.xml", (_req, res) => {
    res.status(200).set({
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    }).end(buildSitemap());
  });
}
