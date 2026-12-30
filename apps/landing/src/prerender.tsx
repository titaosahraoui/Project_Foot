import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App";
import { appLinkFiles } from "./lib/appLinks";
import { siteConfig, siteUrl } from "./lib/config";
import { buildRootCss } from "./lib/cssVars";
import { PrerenderPath } from "./lib/router";
import { allRoutes, localeOf, resolveRoute, routeKey } from "./lib/routes";
import { headHtml, pageHead, robotsTxt, sitemapXml } from "./lib/seo";

/**
 * Build step: writes static HTML for every route into `dist/`, plus `404.html`, `sitemap.xml`,
 * `robots.txt` and the files that let Team links open the app. It runs in Node after the client
 * build, as the last part of `pnpm build`:
 *
 *   vite build                             the client bundle; `dist/index.html` is the template here
 *   vite build --ssr src/prerender.tsx     this file, compiled for Node
 *   node node_modules/.prerender/prerender.js
 *
 * Each page gets its own `<head>` (title, description, share image, canonical and language links)
 * and its markup, which the browser then hydrates (`main.tsx`).
 */

const DIST = resolve(process.cwd(), "dist");

/** A path that matches no route, in the default language: it renders the missing-page screen. */
const NOT_FOUND_PATH = "/404";

/**
 * Puts the stylesheet into the page and preloads the two fonts the first screen is set in, so the
 * first paint does not wait for a second request. The stylesheet is about 8 kB compressed, which
 * costs less inline than the round trip does on a phone connection.
 */
async function inlineStyles(template: string): Promise<string> {
  const link = template.match(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/);
  if (!link?.[1]) throw new Error("prerender: index.html has no stylesheet link");
  const css = await readFile(resolve(DIST, link[1]), "utf8");

  const preloads = FIRST_SCREEN_FONTS.map((font) => {
    const href = css.match(new RegExp(`/assets/${font}-[\\w-]+\\.woff2`))?.[0];
    if (!href) throw new Error(`prerender: the stylesheet has no ${font} font`);
    return `<link rel="preload" as="font" type="font/woff2" crossorigin href="${href}" />`;
  });

  return replaceOnce(template, link[0], [...preloads, `<style>${css}</style>`].join("\n"));
}

/** The display face of the headline and the body face, in the subset French and English use. */
const FIRST_SCREEN_FONTS = ["barlow-condensed-latin-800-normal", "inter-latin-wght-normal"];

function renderPage(template: string, path: string, site: string): string {
  const target = { route: resolveRoute(path), locale: localeOf(path) };
  const markup = renderToString(
    <StrictMode>
      <PrerenderPath.Provider value={path}>
        <App />
      </PrerenderPath.Provider>
    </StrictMode>,
  );
  const head = `${headHtml(pageHead(target, site))}\n<style data-tokens>${buildRootCss()}</style>`;

  let html = template;
  html = replaceOnce(html, /<html lang="[^"]*">/, `<html lang="${target.locale}">`);
  html = replaceOnce(html, /<title>[^<]*<\/title>/, head);
  html = replaceOnce(
    html,
    '<div id="root"></div>',
    `<div id="root" data-route="${routeKey(target)}">${markup}</div>`,
  );
  return html;
}

/** Fills in one place in the template, and fails the build if that place is not there. */
function replaceOnce(html: string, target: string | RegExp, replacement: string): string {
  const found = typeof target === "string" ? html.includes(target) : target.test(html);
  if (!found) throw new Error(`prerender: index.html has no ${String(target)}`);
  // A function replacement keeps a `$` in the page's text from being read as a pattern.
  return html.replace(target, () => replacement);
}

async function write(file: string, content: string): Promise<void> {
  const target = resolve(DIST, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, "utf8");
}

async function main(): Promise<void> {
  const env = { ...import.meta.env, ...process.env };
  const site = siteUrl(env);
  const template = await inlineStyles(await readFile(resolve(DIST, "index.html"), "utf8"));

  const pages = [
    ...allRoutes().map(({ path }) => ({
      path,
      file: path === "/" ? "index.html" : `${path.slice(1)}/index.html`,
    })),
    { path: NOT_FOUND_PATH, file: "404.html" },
  ];

  // Render everything before writing: `index.html` is both the template and the first page.
  const files = [
    ...pages.map(({ path, file }) => ({ file, content: renderPage(template, path, site) })),
    { file: "sitemap.xml", content: sitemapXml(site) },
    { file: "robots.txt", content: robotsTxt(site) },
    ...appLinkFiles(env),
  ];
  for (const { file, content } of files) await write(file, content);

  console.info(`prerender: wrote ${files.map(({ file }) => file).join(", ")} for ${site}`);
  if (!siteConfig.contactEmail) {
    console.warn(
      "prerender: VITE_CONTACT_EMAIL is not set. The privacy policy and Delete your account say the address is coming.",
    );
  }
}

await main();
