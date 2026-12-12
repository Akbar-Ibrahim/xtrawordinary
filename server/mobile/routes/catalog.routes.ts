import type { Express } from "express";
import { storage } from "../../storage";
import { buildMobileGameCatalog } from "../catalog";

export function registerMobileCatalogRoutes(app: Express): void {
  app.get("/api/mobile/games", async (_req, res) => {
    try {
      const games = await storage.getGames();
      res.json({
        version: 1,
        games: buildMobileGameCatalog(games),
      });
    } catch {
      res.status(500).json({ message: "Failed to fetch mobile game catalogue" });
    }
  });
}
