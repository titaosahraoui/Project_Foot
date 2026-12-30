import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles/global.css";

import { startTransition, StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App";
import { buildRootCss } from "./lib/cssVars";
import { localeOf, resolveRoute, routeKey } from "./lib/routes";

// Design tokens become CSS variables before the first paint. Prerendered HTML already carries them.
if (!document.querySelector("style[data-tokens]")) {
  const tokenStyles = document.createElement("style");
  tokenStyles.dataset.tokens = "";
  tokenStyles.textContent = buildRootCss();
  document.head.append(tokenStyles);
}

const container = document.getElementById("root")!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

// Take over the prerendered HTML when it is for this URL. Otherwise render from scratch: the dev
// server has no prerendered HTML, and a missing page is served the French 404 whatever its language.
const { pathname } = window.location;
const here = routeKey({ route: resolveRoute(pathname), locale: localeOf(pathname) });
if (container.dataset.route === here) {
  // As a transition, hydration works in short slices instead of one long task, so the page stays
  // responsive on a slow phone while it takes over.
  startTransition(() => {
    hydrateRoot(container, app);
  });
} else {
  createRoot(container).render(app);
}

// Vercel Analytics, fetched after the page so it never delays it. It only reports from a Vercel deploy.
// It reports the address without its `#` part, which holds the Team code on the Join page.
if (import.meta.env.PROD) {
  void import("@vercel/analytics").then(({ inject }) =>
    inject({ beforeSend: (event) => ({ ...event, url: event.url.replace(/#.*/, "") }) }),
  );
}
