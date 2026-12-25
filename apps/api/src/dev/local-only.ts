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
    // Prisma lets a `host` parameter replace the address; Redis ignores it. Every one must be local.
    const remoteHost = [url.hostname, ...url.searchParams.getAll("host")].find(
      (host) => !LOCAL_HOSTS.has(host),
    );
    if (remoteHost !== undefined) {
      throw new Error(
        `${name} points at ${remoteHost || "no host"}, which isn't this computer. Nothing was changed. ` +
          "For a private world of your own, run: pnpm local-world",
      );
    }
  }
}
