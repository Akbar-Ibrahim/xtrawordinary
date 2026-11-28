import { type Express } from "express";
import { createServer as createViteServer, createLogger } from "vite";
import { type Server } from "http";
import viteConfig from "../vite.config";
import fs from "fs";
import path from "path";
import { nanoid } from "nanoid";
import { injectMetaTags } from "./seo";
import { isAssetOrApiPath, redirectPageAliases, resolvePageResponse } from "./page-response";
import { injectNoScriptPageContent } from "./public-page-content";

const viteLogger = createLogger();

export async function setupVite(server: Server, app: Express) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server, path: "/vite-hmr" },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: "custom",
  });

  app.use(redirectPageAliases);
  app.use(vite.middlewares);

  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const pathname = req.originalUrl.split("?")[0];
      const response = await resolvePageResponse(pathname);
      if ((response.status === 404 && isAssetOrApiPath(pathname))
        || (req.method !== "GET" && req.method !== "HEAD")) {
        return res.status(404).type("text").send("Not found");
      }
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "..",
        "client",
        "index.html",
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`,
      );
      const page = await vite.transformIndexHtml(url, template);
      const withMetadata = injectMetaTags(page, req.originalUrl, response);
      const html = injectNoScriptPageContent(withMetadata, req.originalUrl, response);
      if (response.status !== 200) res.set("Cache-Control", "no-store");
      res.status(response.status).set({ "Content-Type": "text/html" }).end(html);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}
