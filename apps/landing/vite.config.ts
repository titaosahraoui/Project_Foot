import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react()],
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
});
