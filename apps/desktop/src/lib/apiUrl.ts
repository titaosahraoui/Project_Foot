const DEVELOPMENT_API_URL = "http://localhost:4000";

/**
 * The API base URL from `VITE_API_URL`. Development falls back to the local API; a production
 * build must set it, so an installer never ships pointing at a developer's machine.
 */
export function resolveApiUrl({
  value,
  production,
}: {
  value: string | undefined;
  production: boolean;
}): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    if (production) {
      throw new Error("VITE_API_URL must be set for a production build of the desktop app.");
    }
    return DEVELOPMENT_API_URL;
  }
  if (!/^https?:\/\/[^/\s]+/.test(trimmed)) {
    throw new Error(`VITE_API_URL must be an http(s) URL, got "${trimmed}".`);
  }
  return trimmed.replace(/\/+$/, "");
}

/**
 * Whether Vite is building an installer: the Tauri CLI runs `vite build` with `TAURI_ENV_PLATFORM`
 * set (and `TAURI_ENV_DEBUG` for `--debug`). Only a release must name its API; a plain
 * `vite build` from Turbo, the client gate or CI only checks that the app compiles.
 */
export function isReleaseBuild({
  command,
  env,
}: {
  command: "build" | "serve";
  env: Record<string, string | undefined>;
}): boolean {
  return command === "build" && Boolean(env.TAURI_ENV_PLATFORM) && env.TAURI_ENV_DEBUG !== "true";
}
