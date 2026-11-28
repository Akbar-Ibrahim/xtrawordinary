import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile, mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Server } from "node:http";
import express from "express";
import { EXPLORE_ALIAS, EXPLORE_DIRECTORY, EXPLORE_GAMES, getExploreMetadata } from "../shared/explore-catalogue";
import { PAGE_ROUTES } from "../shared/page-routes";
import { gamesData } from "./game-data";
import { serveStatic } from "./static";
import { resolvePageResponse } from "./page-response";
import { injectMetaTags, resolvePageMeta, SITE_BASE_URL } from "./seo";
import { buildSitemap, registerSitemapRoute } from "./sitemap";

let directory: string;
let server: Server;
let origin: string;
const game = gamesData[0];
const databaseGame = {
  ...game,
  slug: "database-only",
  name: "Database Game",
  longDescription: "This database-backed game page has a current public explanation.",
  rules: ["Use the database-backed rules to play this game."],
};
const escapeHtml = (text: string) => text
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "public-page-seo-"));
  await mkdir(join(directory, "assets"));
  const template = process.env.SEO_TEST_BUILT_HTML ?? "client/index.html";
  await writeFile(join(directory, "index.html"), await readFile(template, "utf8"));
  await writeFile(join(directory, "assets", "app.js"), "console.log('fixture');");
  await writeFile(join(directory, "robots.txt"), await readFile("client/public/robots.txt", "utf8"));
  const app = express();
  registerSitemapRoute(app);
  // Stand-in for existing API/share handlers, which precede the HTML fallback.
  app.get("/api/example", (_req, res) => res.json({ ok: true }));
  app.get("/share/challenge/test", (_req, res) => res.type("html").send("<title>Share</title>"));
  serveStatic(app, {
    distPath: directory,
    getGame: async (slug) => {
      if (slug === "unavailable") throw new Error("Database unavailable");
      if (slug === databaseGame.slug) return databaseGame;
      return slug === game.slug ? game : undefined;
    },
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert(address && typeof address === "object");
  origin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (directory) await rm(directory, { recursive: true, force: true });
});

test("shared page patterns match every declared client route exactly", async () => {
  const source = await readFile("client/src/App.tsx", "utf8");
  const routes = [...source.matchAll(/<Route path="([^"]+)"/g)].map((match) => match[1]);
  const expected = [...PAGE_ROUTES, EXPLORE_DIRECTORY.path, ...EXPLORE_GAMES.map((tool) => tool.path), EXPLORE_ALIAS.from];
  assert.deepEqual([...routes].sort(), expected.sort());
});

test("production homepage HTML contains metadata and existing structured data", async () => {
  const response = await fetch(`${origin}/?campaign=test`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<title[^>]*>xtraWordinary - Free Word Games Collection<\/title>/);
  assert.match(html, /name="description"/);
  assert(html.includes(`rel="canonical" href="${SITE_BASE_URL}/"`));
  assert.match(html, /"@type": "WebSite"/);
  assert(!html.includes("__PUBLIC_PAGE_CONTENT__"));
  assert(!html.includes("<!-- __SEO_HEAD__ -->"));
});

test("template URL variants redirect without exposing raw HTML", async () => {
  for (const path of ["/index.html", "/%69ndex.html", "/index.html/"]) {
    const response = await fetch(`${origin}${path}?source=test`, { redirect: "manual" });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("location"), "/?source=test");
    assert(!(await response.text()).includes("__SEO_HEAD__"));
  }
});

for (const entry of [EXPLORE_DIRECTORY, ...EXPLORE_GAMES]) {
  test(`${entry.path} has specific initial metadata and a single sitemap entry`, async () => {
    const response = await fetch(`${origin}${entry.path}`);
    const html = await response.text();
    const meta = getExploreMetadata(entry.path)!;
    assert.equal(response.status, 200);
    assert(html.includes(`<title data-rh="true">${meta.title.replace(/&/g, "&amp;")} | xtraWordinary</title>`));
    assert(html.includes(`rel="canonical" href="${SITE_BASE_URL}${entry.path}"`));
    assert.match(html, /<noscript>[\s\S]*<main id="no-script-public-content"/);
    assert(html.includes(entry.description));
    if (entry.path === EXPLORE_DIRECTORY.path) {
      for (const tool of EXPLORE_GAMES) assert(html.includes(`href="${tool.path}"`));
    }
    const locations = [...buildSitemap().matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    assert.equal(locations.filter((url) => url === `${SITE_BASE_URL}${entry.path}`).length, 1);
  });
}

test("sitemap contains only unique known pages and excludes the retired Explore alias", async () => {
  const response = await fetch(`${origin}/sitemap.xml`);
  assert.match(response.headers.get("content-type")!, /application\/xml/);
  const xml = await response.text();
  assert(xml.startsWith("<?xml"));
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  assert.equal(new Set(paths).size, paths.length);
  assert(!paths.includes(EXPLORE_ALIAS.from));
  for (const path of paths) {
    assert.equal((await resolvePageResponse(path, async () => game)).status, 200, path);
  }
});

test("the retired Explore link redirects to the canonical tool", async () => {
  const response = await fetch(`${origin}${EXPLORE_ALIAS.from}?depth=2`, { redirect: "manual" });
  assert.equal(response.status, 301);
  assert.equal(response.headers.get("location"), `${EXPLORE_ALIAS.to}?depth=2`);
  assert.equal(resolvePageMeta(EXPLORE_ALIAS.from).canonicalUrl, `${SITE_BASE_URL}${EXPLORE_ALIAS.to}`);
});

test("unknown pages and games return 404 HTML with accurate metadata", async () => {
  for (const path of ["/not-a-real-page", "/explore/missing", "/game/not-a-real-game"]) {
    const response = await fetch(`${origin}${path}`);
    const html = await response.text();
    assert.equal(response.status, 404, path);
    assert.match(response.headers.get("content-type")!, /text\/html/);
    assert.match(html, /Page Not Found/);
    assert.match(html, /content="noindex"/);
    assert(!html.includes('"@type": "VideoGame"'));
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("known dynamic and protected routes still load the app shell", async () => {
  for (const path of ["/admin", "/friends", "/my-quizzes", "/settings/notifications", "/verify-email?token=test",
    "/u/player.name", "/profile/23", "/groups/12/rounds/34/play", "/groups/12/seasons/3",
    "/quiz/EXAMPLE/results", "/duel/room", "/team-race/room", "/word-wars/1/match/2", "/guild-wars/1"]) {
    assert.equal((await fetch(`${origin}${path}`)).status, 200, path);
  }
});

test("game pages use configured storage metadata, while storage failures return 503", async () => {
  const response = await fetch(`${origin}/game/${game.slug}`);
  const gameHtml = await response.text();
  assert.equal(response.status, 200);
  assert.match(gameHtml, /"@type": "VideoGame"/);
  assert(gameHtml.includes(escapeHtml(game.longDescription)));
  assert(game.rules.every((rule) => gameHtml.includes(escapeHtml(rule))));
  assert.match(gameHtml, /<noscript>[\s\S]*<h2>How to Play<\/h2>/);
  const unavailable = await fetch(`${origin}/game/unavailable`);
  assert.equal(unavailable.status, 503);
  assert.match(await unavailable.text(), /Temporarily Unavailable/);
  const html = injectMetaTags("<!-- __SEO_HEAD__ -->", "/game/database-only", { status: 200, game: databaseGame });
  assert(html.includes("Database Game"));
  assert(html.includes('"@type": "VideoGame"'));
  const databaseResponse = await fetch(`${origin}/game/${databaseGame.slug}`);
  const databaseHtml = await databaseResponse.text();
  assert.equal(databaseResponse.status, 200);
  assert(databaseHtml.includes(escapeHtml(databaseGame.longDescription)));
  assert(databaseHtml.includes(escapeHtml(databaseGame.rules[0])));
});

test("assets, robots, existing APIs, and sharing handlers are preserved", async () => {
  assert.equal((await fetch(`${origin}/assets/app.js`)).status, 200);
  const robots = await fetch(`${origin}/robots.txt`);
  assert.match(await robots.text(), /^User-agent:/);
  assert.deepEqual(await (await fetch(`${origin}/api/example`)).json(), { ok: true });
  assert.equal(await (await fetch(`${origin}/share/challenge/test`)).text(), "<title>Share</title>");
  for (const path of ["/assets/missing.js", "/missing.png", "/api/missing", "/src/missing.tsx"]) {
    const response = await fetch(`${origin}${path}`);
    assert.equal(response.status, 404);
    assert(!response.headers.get("content-type")?.includes("text/html"));
    assert(!(await response.text()).includes("<div id=\"root\">"));
  }
});
