import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test as base, chromium, expect, type Browser, type Page } from "@playwright/test";
import { appLaunchEnv, credentialListed, credentialTarget, readSuiteSettings } from "./runner/config";

/** Every seeded account uses this password (`docs/seed-accounts.md`). */
export const SEED_PASSWORD = "password123";

export const accounts = {
  pitchOwner: { email: "owner@footconnect.local", name: "Karim Haddad" },
  admin: { email: "admin@footconnect.local", name: "Nadia Benali" },
  player: { email: "captain.a@footconnect.local", name: "Yacine Belkacem" },
} as const;

const settings = readSuiteSettings(process.env);
const cdpUrl = `http://127.0.0.1:${settings.cdpPort}`;
const LAUNCH_TIMEOUT_MS = 30_000;

/** One running instance of the app, driven over WebView2's debug port. */
export type RunningApp = {
  page: Page;
  /** Ends the app's process tree, as closing its window would. */
  quit(): Promise<void>;
};

async function waitFor<T>(what: string, probe: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + LAUNCH_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const value = await probe().catch(() => undefined);
    if (value !== undefined) return value;
    await new Promise((wait) => setTimeout(wait, 250));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const debugPortAnswers = async () => ((await fetch(`${cdpUrl}/json/version`)).ok ? true : undefined);
const debugPortClosed = async () => {
  try {
    await fetch(`${cdpUrl}/json/version`);
    return undefined;
  } catch {
    return true;
  }
};

async function launch(): Promise<RunningApp> {
  if (await debugPortAnswers().catch(() => undefined)) {
    throw new Error(`Something already answers on the WebView2 debug port ${settings.cdpPort}.`);
  }
  const child: ChildProcess = spawn(settings.appPath, [], {
    env: { ...process.env, ...appLaunchEnv({ cdpPort: settings.cdpPort, profileDir: settings.profileDir }) },
    stdio: "ignore",
  });
  const exited = new Promise<void>((done) => child.once("exit", () => done()));
  let browser: Browser | undefined;
  let quitting: Promise<void> | undefined;
  // Idempotent: a test may quit an instance itself, and the fixture quits every instance after it.
  const quit = () =>
    (quitting ??= (async () => {
      await browser?.close().catch(() => undefined);
      if (child.pid && child.exitCode === null) {
        spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      }
      await exited;
      // The next launch needs the port, and WebView2 needs its profile folder unlocked.
      await waitFor("the WebView2 debug port to close", debugPortClosed);
    })());
  try {
    await waitFor("the WebView2 debug port", debugPortAnswers);
    browser = await chromium.connectOverCDP(cdpUrl);
    const context = browser.contexts()[0] ?? (await waitFor("the webview", async () => browser?.contexts()[0]));
    const page = context.pages()[0] ?? (await context.waitForEvent("page"));
    await page.waitForLoadState("domcontentloaded");
    return { page, quit };
  } catch (error) {
    await quit();
    throw error;
  }
}

/** The app's refresh token entry for the test API, read through `cmdkey` like any other tool would. */
export const testSession = {
  target: credentialTarget(settings.apiUrl),
  isStored(): boolean {
    const output = spawnSync("cmdkey", [`/list:${this.target}`], { encoding: "utf8" }).stdout ?? "";
    return credentialListed(output, this.target);
  },
  delete(): void {
    spawnSync("cmdkey", [`/delete:${this.target}`], { stdio: "ignore" });
  },
};

/** Calls the test API directly, for setup the app has no screen for yet. */
export const testApi = {
  async signIn(email: string, password = SEED_PASSWORD, surface: "desktop" | "mobile" = "desktop"): Promise<string> {
    const response = await fetch(`${settings.apiUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, surface }),
    });
    if (!response.ok) throw new Error(`Sign-in as ${email} failed with ${response.status}`);
    return ((await response.json()) as { accessToken: string }).accessToken;
  },
  /** The match ids of the owner's Bookings that involve the named Team, newest first. */
  async ownerMatchIdsWithTeam(ownerEmail: string, teamName: string): Promise<string[]> {
    const token = await testApi.signIn(ownerEmail);
    const response = await fetch(`${settings.apiUrl}/api/v1/bookings/owner?page=1&pageSize=100`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`Listing the owner's Bookings failed with ${response.status}`);
    const { items } = (await response.json()) as {
      items: { matchId: string | null; startAt: string; challengerTeam?: { name: string }; opponentTeam?: { name: string } }[];
    };
    return items
      .filter((b) => b.matchId && (b.challengerTeam?.name === teamName || b.opponentTeam?.name === teamName))
      .sort((a, b) => b.startAt.localeCompare(a.startAt))
      .map((b) => b.matchId as string);
  },
  /**
   * A Captain requests a Booking for their accepted challenge, as the Player app does: the first
   * free Slot of the named Pitch's first Game Option that the challenge accepts.
   */
  async requestBooking(captainEmail: string, pitchName: string): Promise<void> {
    const token = await testApi.signIn(captainEmail, SEED_PASSWORD, "mobile");
    const call = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
      const response = await fetch(`${settings.apiUrl}/api/v1${path}`, {
        ...init,
        headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...init.headers },
      });
      if (!response.ok) throw new Error(`${path} failed with ${response.status}: ${await response.text()}`);
      return (await response.json()) as T;
    };
    const { items } = await call<{ items: { type: string; challengeId?: string }[] }>("/bookings/action-queue");
    const challengeId = items.find((item) => item.type === "CAPTAIN_BOOK")?.challengeId;
    if (!challengeId) throw new Error(`${captainEmail} has no accepted challenge to book`);
    const { overlappingWindow, format } = await call<{
      overlappingWindow: { startAt: string; endAt: string };
      format: string;
    }>(`/matchmaking/challenges/${challengeId}`);
    const pitches = await call<{ id: string; name: string }[]>("/pitches");
    const pitchId = pitches.find((pitch) => pitch.name === pitchName)?.id;
    const { gameOptions } = await call<{ gameOptions: { id: string; format: string }[] }>(`/pitches/${pitchId}`);
    const gameOptionId = gameOptions.find((option) => option.format === format)?.id;
    if (!gameOptionId) throw new Error(`${pitchName} has no Game Option for ${format}`);
    const slotQuery = new URLSearchParams({ from: overlappingWindow.startAt, to: overlappingWindow.endAt, gameOptionId });
    const [slot] = await call<{ startAt: string }[]>(`/pitches/${pitchId}/available-slots?${slotQuery}`);
    if (!slot) throw new Error(`${pitchName} has no free Slot in the challenge's window`);
    await call("/bookings", {
      method: "POST",
      headers: { "Idempotency-Key": randomUUID() },
      body: JSON.stringify({ challengeId, pitchId, gameOptionId, startAt: slot.startAt }),
    });
  },
  /** A new Pitch Owner with a temporary password, as an Admin creates one. */
  async createPitchOwner(email: string, displayName: string): Promise<string> {
    const token = await testApi.signIn(accounts.admin.email);
    const response = await fetch(`${settings.apiUrl}/api/v1/admin/pitch-owners`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ email, displayName }),
    });
    if (!response.ok) throw new Error(`Creating a Pitch Owner failed with ${response.status}`);
    return ((await response.json()) as { temporaryPassword: string }).temporaryPassword;
  },
};

/** Fills the sign-in form and submits it. */
export async function signIn(page: Page, email: string, password = SEED_PASSWORD): Promise<void> {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Opens the account menu at the foot of the sidebar. Its button's name holds the display name and the email. */
export async function openAccountMenu(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name }).click();
}

/** Signs out from the account menu. */
export async function signOut(page: Page, name: string): Promise<void> {
  await openAccountMenu(page, name);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
}

/** The account menu shows who is signed in. */
export async function expectSignedInAs(page: Page, name: string): Promise<void> {
  await expect(page.getByRole("button", { name })).toBeVisible();
}

/** Opens a path inside the app the way a reload would: the session is restored from Credential Manager. */
export async function openPath(page: Page, path: string): Promise<void> {
  await page.goto(new URL(path, page.url()).href);
}

/**
 * `desktop.launch()` starts the app; every instance a test launched is quit after it. Each test
 * starts and ends with no stored session for the test API.
 */
export const test = base.extend<{ desktop: { launch(): Promise<RunningApp> } }>({
  // eslint-disable-next-line no-empty-pattern
  desktop: async ({}, use) => {
    const running: RunningApp[] = [];
    testSession.delete();
    await use({
      launch: async () => {
        const app = await launch();
        running.push(app);
        return app;
      },
    });
    for (const app of running) await app.quit();
    testSession.delete();
  },
});

export { expect };
