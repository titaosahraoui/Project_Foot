const DATABASE_URL = "postgresql://local:local@127.0.0.1:54331/footconnect_local";

/**
 * The settings `pnpm local-world` runs with. They are set in the process before `.env` is read, and
 * dotenv never replaces a variable that is already set, so the connections in `.env` are ignored.
 * The ports are those in `docker-compose.local.yml`.
 */
export const LOCAL_WORLD_ENV = {
  NODE_ENV: "development",
  DATABASE_URL,
  DIRECT_URL: DATABASE_URL,
  REDIS_URL: "redis://127.0.0.1:63801",
  // Every city. Not read from packages/shared: `pnpm local-world` loads this before it builds the packages.
  OPEN_CITIES: "ALGIERS,BLIDA,ORAN",
  // Apple works in Expo Go on an iPhone. Google needs a build of our own.
  APPLE_SIGN_IN_PLATFORMS: "ios",
  APPLE_ACCEPT_EXPO_GO: "true",
  // Pushes go to the log. No token either, so nothing here could reach Expo.
  PUSH_PLATFORMS: "ios,android",
  PUSH_LOG_ONLY: "true",
  EXPO_ACCESS_TOKEN: "",
  API_PORT: "4000",
  // On a phone, the Player app replaces `localhost` with this computer's address (its lib/api.ts).
  EXPO_PUBLIC_API_URL: "http://localhost:4000",
  // Expo Go can't receive pushes. The app shows a stand-in for the phone's prompt (its lib/push-phone.ts).
  EXPO_PUBLIC_PUSH_STAND_IN: "true",
  // The dashboard's Vite config prefers this to the one in apps/desktop/.env.
  VITE_API_URL: "http://localhost:4000",
  RUN_WORKER_IN_PROCESS: "true",
} as const;
