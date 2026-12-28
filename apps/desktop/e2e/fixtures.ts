import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { test as base, chromium, expect, type Page } from "@playwright/test";
import { credentialListed, credentialTarget, readSuiteSettings } from "./runner/config";

/** Every seeded account uses this password (`docs/seed-accounts.md`). */
export const SEED_PASSWORD = "password123";

export const accounts = {
  pitchOwner: { email: "owner@footconnect.local", name: "Karim Haddad" },
  admin: { email: "admin@footconnect.local", name: "Nadia Benali" },
  player: { email: "captain.a@footconnect.local", name: "Yacine Belkacem" },
} as const;

const settings = readSuiteSettings(process.env);
const APP_ORIGIN = "http://tauri.localhost";

/** The app under test, for starting it a second time. */
export const { appPath } = settings;

type Account = (typeof accounts)[keyof typeof accounts];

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

/**
 * Collects the page's Windows alerts instead of showing them on the screen of whoever runs the suite.
 * Lasts until the page is loaded again.
 */
export async function captureWindowsAlerts(page: Page): Promise<() => Promise<string[]>> {
  type Scope = { Notification: unknown; windowsAlerts: string[] };
  await page.evaluate(() => {
    const scope = window as unknown as Scope;
    scope.windowsAlerts = [];
    // The notification plugin replaces this class with one that asks Windows.
    scope.Notification = class {
      constructor(title: string, { body }: { body: string }) {
        scope.windowsAlerts.push(`${title}: ${body}`);
      }
    };
  });
  return () => page.evaluate(() => (window as unknown as Scope).windowsAlerts);
}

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

/** The app's one window, put into a known state at the start of a test. */
class Dashboard {
  constructor(readonly page: Page) {}

  /** Signed in as a seeded account, on Today. Signs in only when another account, or none, is. */
  async as(account: Account): Promise<Page> {
    await this.load("/");
    if (!(await this.page.getByRole("button", { name: account.email }).isVisible())) {
      await this.signedOut();
      await signIn(this.page, account.email);
    }
    await expect(this.page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    await expectSignedInAs(this.page, account.name);
    return this.page;
  }

  /** On the sign-in screen, with no stored session. */
  async signedOut(): Promise<Page> {
    testSession.delete();
    await this.load("/login");
    await expect(this.page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    return this.page;
  }

  /** Loads a page afresh, so no dialog, toast or preference is left from the test before. */
  private async load(path: string): Promise<void> {
    await this.page.evaluate(() => window.localStorage.clear());
    await this.page.goto(APP_ORIGIN + path);
    await this.page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 15_000 });
  }
}

/**
 * Every test shares the window the runner opened: nothing here starts or closes the app. A test
 * begins with `dashboard.as(account)` or `dashboard.signedOut()`.
 */
export const test = base.extend<object, { dashboard: Dashboard }>({
  dashboard: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${settings.cdpPort}`).catch(() => {
        throw new Error("The dashboard window is closed. Leave it open until the suite ends, then run it again.");
      });
      const page = browser.contexts()[0]?.pages()[0];
      if (!page) throw new Error("The dashboard window has no page.");
      await use(new Dashboard(page));
      // Only disconnects: the window stays open for the next worker.
      await browser.close();
    },
    { scope: "worker" },
  ],
});

export { expect };
