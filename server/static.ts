import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { injectMetaTags } from "./seo";
import { isAssetOrApiPath, redirectPageAliases, resolvePageResponse, type GameLookup } from "./page-response";
import { injectNoScriptPageContent } from "./public-page-content";

export function serveStatic(app: Express, options: { distPath?: string; getGame?: GameLookup } = {}) {
  const distPath = options.distPath ?? path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  app.use(redirectPageAliases);
  app.use(express.static(distPath, { index: false, redirect: false }));

  // Cache the HTML template in memory — read from disk once, then reuse.
  let cachedTemplate: string | null = null;

  // Fall through to index.html for all client-side routes, injecting
  // server-side SEO meta tags so crawlers see the correct title and description
  // without needing to execute JavaScript.
  app.use("*", async (req, res) => {
    try {
      const pathname = req.originalUrl.split("?")[0];
      const page = await resolvePageResponse(pathname, options.getGame);
      if (page.status === 404 && isAssetOrApiPath(pathname)) {
        return res.status(404).type("text").send("Not found");
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        return res.status(404).type("text").send("Not found");
      }
      if (!cachedTemplate) {
        cachedTemplate = await fs.promises.readFile(
          path.resolve(distPath, "index.html"),
          "utf-8",
        );
      }
      const withMetadata = injectMetaTags(cachedTemplate, req.originalUrl, page);
      const html = injectNoScriptPageContent(withMetadata, req.originalUrl, page);
      if (page.status !== 200) res.set("Cache-Control", "no-store");
      res.status(page.status).set({ "Content-Type": "text/html" }).end(html);
    } catch {
      res.status(500).send("Internal server error");
    }
  });
}
