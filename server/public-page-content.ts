import type { Game } from "@shared/schema";
import { getGameDetailDescription, getGameDetailRules } from "@shared/schema";
import {
  EXPLORE_DIRECTORY,
  EXPLORE_GAMES,
  getExploreMetadata,
} from "@shared/explore-catalogue";

type ResolvedPage = {
  status: number;
  game?: Game;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

function renderExploreFallback(path: string): string | undefined {
  if (path === EXPLORE_DIRECTORY.path) {
    const links = EXPLORE_GAMES.map((tool) =>
      `<li><a href="${escapeHtml(tool.path)}">${escapeHtml(tool.title)}</a> — ${escapeHtml(tool.description)}</li>`,
    ).join("");

    return `
      <h1>${escapeHtml(EXPLORE_DIRECTORY.title)}</h1>
      <p>${escapeHtml(EXPLORE_DIRECTORY.description)}</p>
      <h2>Explore tools</h2>
      <ul>${links}</ul>`;
  }

  const tool = getExploreMetadata(path);
  if (!tool || tool.path === EXPLORE_DIRECTORY.path) return undefined;

  return `
    <h1>${escapeHtml(tool.title)}</h1>
    <p>${escapeHtml(tool.description)}</p>
    <p>Use this tool to explore dictionary words and letter patterns.</p>
    <p><a href="${EXPLORE_DIRECTORY.path}">Browse all Explore tools</a></p>`;
}

function renderGameFallback(game: Game): string {
  const context = {
    isSenderMode: false,
    isReceiverMode: false,
    isCustomPlay: false,
  };
  const description = getGameDetailDescription(game, context);
  const rules = getGameDetailRules(game, context)
    .map((rule) => `<li>${escapeHtml(rule)}</li>`)
    .join("");

  return `
    <h1>${escapeHtml(game.name)}</h1>
    <p>${escapeHtml(description)}</p>
    <h2>How to Play</h2>
    <ul>${rules}</ul>
    <p><a href="/">Browse all word games</a></p>`;
}

/**
 * Include useful public content in the initial HTML for browsers/crawlers
 * without JavaScript. The interactive React app remains the sole experience
 * when scripts are enabled.
 */
export function renderNoScriptPageContent(pathname: string, page?: ResolvedPage): string {
  const path = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (page?.status !== 200) return "";

  let content = renderExploreFallback(path);
  if (!content && /^\/game\/[^/]+\/?$/i.test(path) && page.game) {
    content = renderGameFallback(page.game);
  }
  if (!content) return "";

  return `
    <noscript>
      <main id="no-script-public-content" style="max-width: 52rem; margin: 2rem auto; padding: 0 1rem; color: #242923; font: 16px/1.6 system-ui, sans-serif">
        ${content}
      </main>
    </noscript>`;
}

export function injectNoScriptPageContent(
  html: string,
  pathname: string,
  page?: ResolvedPage,
): string {
  return html.replace(
    "<!-- __PUBLIC_PAGE_CONTENT__ -->",
    renderNoScriptPageContent(pathname, page),
  );
}
