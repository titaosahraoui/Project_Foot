import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import { isReleaseBuild, resolveApiUrl } from "./src/lib/apiUrl";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(({ command, mode }) => {
  // Resolved once here and baked into the bundle. An installer build without VITE_API_URL fails
  // now rather than at the first sign-in on a venue PC.
  const env = { ...loadEnv(mode, fromRoot("."), "VITE_"), ...process.env };
  const apiUrl = resolveApiUrl({
    value: env.VITE_API_URL,
    production: isReleaseBuild({ command, env }),
  });

  return {
  define: { "import.meta.env.VITE_API_URL": JSON.stringify(apiUrl) },
  plugins: [
    // Must run before the React plugin: it generates src/routeTree.gen.ts from src/routes/.
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      "@": fromRoot("./src"),
      // Read workspace packages from source: their build output is CommonJS, which Vite does not
      // pre-bundle for linked workspace packages.
      "@footconnect/shared": fromRoot("../../packages/shared/src/index.ts"),
      "@footconnect/api-client": fromRoot("../../packages/api-client/src/index.ts"),
      "@footconnect/ui": fromRoot("../../packages/ui/src/index.ts"),
    },
  },
  // Tauri prints its own output; keep Vite from clearing it.
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  // WebView2 is Chromium: target what it runs, not old browsers.
  build: { target: "chrome105" },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "e2e/**/*.test.ts"],
  },
  };
});
