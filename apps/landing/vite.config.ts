import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Makes `vite preview` serve the prerendered files the way Vercel does: `/en` answers with
 * `dist/en/index.html`, not only `/en/`. Together with `appType: "mpa"`, each route gets its own
 * HTML, and an unknown path gets `404.html` with a 404 status.
 */
function servePrerenderedRoutes(): Plugin {
  return {
    name: "footconnect:serve-prerendered-routes",
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        const [path = "/", query] = (request.url ?? "/").split("?");
        const isRoute =
          !path.endsWith("/") && !path.startsWith("/.well-known/") && extname(path) === "";
        if (!isRoute) return next();
        if (existsSync(fromRoot(`./dist${path}/index.html`))) {
          request.url = `${path}/index.html${query ? `?${query}` : ""}`;
          return next();
        }
        response.statusCode = 404;
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(readFileSync(fromRoot("./dist/404.html")));
      });
    },
  };
}

export default defineConfig(({ isPreview }) => ({
  // The dev server keeps the single-page fallback: it has no prerendered files.
  appType: isPreview ? "mpa" : "spa",
  plugins: [react(), servePrerenderedRoutes()],
  resolve: {
    alias: {
      "@": fromRoot("./src"),
      // Read the tokens from source: the package's build output is CommonJS, which Vite does not
      // pre-bundle for linked workspace packages.
      "@footconnect/ui": fromRoot("../../packages/ui/src/index.ts"),
    },
  },
  // The 3D chunk holds all of three.js (about 250 kB gzipped). It is expected to be this big and is
  // fetched on its own, only by devices that render the scene.
  build: { chunkSizeWarningLimit: 1000 },
  server: { port: 3100 },
  preview: { port: 3100 },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
}));
