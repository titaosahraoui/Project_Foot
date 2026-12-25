const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

type ServiceUrls = { DATABASE_URL: string; REDIS_URL: string };

/**
 * Throws unless the database and Redis are both on this computer. The Supabase project serves the
 * live pilot, so nothing that wipes data may run against it. Error messages name the host only,
 * never the URL, which holds the password.
 */
export function assertLocalServices(urls: ServiceUrls): void {
  for (const name of ["DATABASE_URL", "REDIS_URL"] as const) {
    const url = new URL(urls[name]);
    // PostgreSQL URLs may name the real host in a `host` parameter, which wins over the address.
    const host = url.searchParams.get("host") ?? url.hostname;
    if (!LOCAL_HOSTS.has(host)) {
      throw new Error(
        `${name} points at ${host || "no host"}, which isn't this computer. Nothing was changed. ` +
          "For a private world of your own, run: pnpm local-world",
      );
    }
  }
}
