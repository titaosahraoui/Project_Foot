/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the FootConnect API, always set by vite.config.ts (see lib/apiUrl.ts). */
  readonly VITE_API_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
