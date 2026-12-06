/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the FootConnect API, always set by vite.config.ts (see lib/apiUrl.ts). */
  readonly VITE_API_URL: string;
  /** Set by the Tauri CLI: "true" for `tauri dev` and `tauri build --debug`. */
  readonly TAURI_ENV_DEBUG?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
