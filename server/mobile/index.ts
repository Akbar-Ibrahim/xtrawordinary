import type { Express } from "express";
import { registerMobileCatalogRoutes } from "./routes/catalog.routes";

export function registerMobileRoutes(app: Express): void {
  registerMobileCatalogRoutes(app);
}
