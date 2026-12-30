import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "src-tauri/**", "src/routeTree.gen.ts"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // Credential Manager is reached only through lib/credentials.ts, the updater and process
      // plugins only through lib/updates.ts, the window only through lib/appWindow.ts, Windows alerts
      // only through lib/windowsAlert.ts, autostart only through lib/autostart.ts, files only through
      // lib/saveFile.ts.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@tauri-apps/api/core",
              importNames: ["invoke"],
              message: "Call Tauri commands only from src/lib/credentials.ts.",
            },
          ],
          patterns: [
            {
              group: ["@tauri-apps/plugin-updater", "@tauri-apps/plugin-process"],
              message: "Reach the updater and relaunch only through src/lib/updates.ts.",
            },
            {
              group: ["@tauri-apps/plugin-autostart"],
              message: "Reach Start with Windows only through src/lib/autostart.ts.",
            },
            {
              group: ["@tauri-apps/api/window"],
              message: "Reach the window only through src/lib/appWindow.ts.",
            },
            {
              group: ["@tauri-apps/plugin-notification"],
              message: "Show Windows alerts only through src/lib/windowsAlert.ts.",
            },
            {
              group: ["@tauri-apps/plugin-dialog", "@tauri-apps/plugin-fs"],
              message: "Save files only through src/lib/saveFile.ts.",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "src/lib/appWindow.ts",
      "src/lib/autostart.ts",
      "src/lib/credentials.ts",
      "src/lib/saveFile.ts",
      "src/lib/updates.ts",
      "src/lib/windowsAlert.ts",
    ],
    rules: { "no-restricted-imports": "off" },
  },
);
