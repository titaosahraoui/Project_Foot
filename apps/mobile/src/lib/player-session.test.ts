import { afterEach, describe, expect, it, vi } from "vitest";
import { createPlayerSession } from "./player-session";

afterEach(() => vi.unstubAllGlobals());

const credentials = { email: "player@example.com", password: "password123" };
const tokens = (id: string) => ({
  user: { id },
  accessToken: id,
  refreshToken: "refresh-" + id,
});
const unauthorized = () => Response.json({}, { status: 401 });

async function setup(
  refresh = async () => Response.json(tokens("new")),
  push = {
    address: async (): Promise<string | null> => null,
    stop: vi.fn(async () => {}),
    forget: vi.fn(async () => {}),
  },
) {
  const storage = {
    getRefreshToken: vi.fn(async () => "refresh-old"),
    saveRefreshToken: vi.fn(async (_token: string) => {}),
    clearRefreshToken: vi.fn(async () => {}),
  };
  const renew = vi.fn(refresh);
  const request = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith("/refresh")) return renew();
    if (url.endsWith("/login")) return Response.json(tokens("old"));
    if (url.endsWith("/logout")) return new Response(null, { status: 204 });
    return new Headers(init.headers).get("Authorization") === "Bearer new"
      ? Response.json({ ok: true })
      : unauthorized();
  });
  vi.stubGlobal("fetch", request);
  const session = createPlayerSession("http://localhost", storage, push);
  const changed = vi.fn();
  session.subscribe(changed);
  await session.login(credentials);
  return { session, storage, changed, renew, request, api: session.api };
}

it("shares one rotation across a Promotion read and acknowledgement and replays the same body", async () => {
  const { api, renew, request, storage } = await setup();
  await Promise.all([api.getMyPromotion(), api.markMyMatchesSeen(7)]);
  expect(renew).toHaveBeenCalledTimes(1);
  expect(storage.saveRefreshToken).toHaveBeenLastCalledWith("refresh-new");
  expect(
    request.mock.calls
      .filter(([url]) => url.endsWith("/seen"))
      .map(([, init]) => init.body),
  ).toEqual(['{"matchNumber":7}', '{"matchNumber":7}']);
});

it("stops after one replay", async () => {
  const { api, renew, request } = await setup(async () =>
    Response.json(tokens("another")),
  );
  await expect(api.getMyPromotion()).rejects.toMatchObject({ status: 401 });
  expect(renew).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(4);
});

it("ends a revoked session with a sign-in notice", async () => {
  const { api, storage, changed } = await setup(async () => unauthorized());
  await expect(api.getMyPromotion()).rejects.toMatchObject({ status: 401 });
  expect(storage.clearRefreshToken).toHaveBeenCalledOnce();
  expect(changed).toHaveBeenLastCalledWith(
    null,
    expect.stringMatching(/sign in/i),
  );
});

it.each([0, 429, 503])(
  "keeps credentials and allows another attempt after %i",
  async (status) => {
    const { api, storage, changed, renew } = await setup();
    if (status) renew.mockResolvedValueOnce(Response.json({}, { status }));
    else renew.mockRejectedValueOnce(new TypeError("offline"));
    await expect(api.getMyPromotion()).rejects.toThrow();
    expect(storage.clearRefreshToken).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(1);
    await expect(api.getMyPromotion()).resolves.toEqual({ ok: true });
  },
);

it.each(["logout", "login"])(
  "ignores a late renewal after %s",
  async (action) => {
    let finish!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const { session, storage, changed, api, renew, request } = await setup(
      () => pending,
    );
    const read = api.getMyPromotion();
    await vi.waitFor(() => expect(renew).toHaveBeenCalledOnce());
    if (action === "logout") await session.logout();
    else {
      request.mockResolvedValueOnce(Response.json(tokens("other")));
      await session.login(credentials);
    }
    finish(Response.json(tokens("new")));
    await expect(read).rejects.toMatchObject({ status: 401 });
    expect(storage.saveRefreshToken).not.toHaveBeenCalledWith("refresh-new");
    expect(changed).toHaveBeenLastCalledWith(
      action === "logout" ? null : { id: "other" },
      null,
    );
  },
);

it("ignores and revokes a sign-in answered after a newer one", async () => {
  const { session, storage, changed, request } = await setup();
  let finish!: (value: Response) => void;
  request.mockReturnValueOnce(new Promise<Response>((resolve) => (finish = resolve)));
  const slow = session.signInWithGoogle({ identityToken: "token", platform: "android" });
  request.mockResolvedValueOnce(Response.json(tokens("newer")));
  await session.login(credentials);
  finish(Response.json(tokens("slow")));
  await slow;
  expect(changed).toHaveBeenLastCalledWith({ id: "newer" }, null);
  expect(storage.saveRefreshToken).not.toHaveBeenCalledWith("refresh-slow");
  expect(request).toHaveBeenLastCalledWith(
    expect.stringMatching(/logout$/),
    expect.objectContaining({ body: '{"refreshToken":"refresh-slow"}' }),
  );
});

it("ignores a registration answered while a newer Google sign-in is still in its sheet", async () => {
  const { session, changed, request } = await setup();
  await session.logout();
  let finish!: (value: Response) => void;
  request.mockReturnValueOnce(new Promise<Response>((resolve) => (finish = resolve)));
  const slow = session.register({ ...credentials, displayName: "Ada" });
  request.mockResolvedValueOnce(Response.json({ nonce: "nonce", expiresAt: "" }));
  await session.createSignInNonce();
  finish(Response.json(tokens("slow")));
  await slow;
  expect(changed).toHaveBeenLastCalledWith(null, null);
});

it("reuses the rotated token when a previous request returns 401 late", async () => {
  const { api, renew, request } = await setup();
  let release!: (response: Response) => void;
  request.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  );
  const late = api.getMyPromotion();
  await api.getMyPromotion();
  release(unauthorized());
  await expect(late).resolves.toEqual({ ok: true });
  expect(renew).toHaveBeenCalledOnce();
});

it("preserves a saved login through an offline launch and shares a retried restore", async () => {
  const storage = {
    getRefreshToken: vi.fn(async () => "saved"),
    saveRefreshToken: vi.fn(async () => {}),
    clearRefreshToken: vi.fn(async () => {}),
  };
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(Response.json(tokens("restored")));
  vi.stubGlobal("fetch", fetch);
  const session = createPlayerSession("http://localhost", storage, { address: async () => null, stop: async () => {}, forget: async () => {} });
  const changed = vi.fn();
  session.subscribe(changed);
  await expect(session.restore()).rejects.toThrow("offline");
  expect(storage.clearRefreshToken).not.toHaveBeenCalled();
  expect(changed).not.toHaveBeenCalled();
  await Promise.all([session.restore(), session.restore()]);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(storage.saveRefreshToken).toHaveBeenCalledWith("refresh-restored");
  expect(changed).toHaveBeenCalledWith({ id: "restored" }, null);
});

it("keeps the wrong-app explanation on an invalidated session", async () => {
  const { api, changed, storage } = await setup(async () =>
    Response.json(
      {
        code: "WRONG_APP_SURFACE",
        message: "Use the dashboard.",
      },
      { status: 403 },
    ),
  );
  await expect(api.getMyPromotion()).rejects.toMatchObject({ status: 401 });
  expect(changed).toHaveBeenLastCalledWith(null, "Use the dashboard.");
  expect(storage.clearRefreshToken).toHaveBeenCalledOnce();
});

it("logout during the launch storage read cancels restoration", async () => {
  const { session, renew, changed } = await setup();
  await session.logout();
  const restoring = session.restore();
  await session.logout();
  await restoring;
  expect(renew).not.toHaveBeenCalled();
  expect(changed).toHaveBeenLastCalledWith(null, null);
});

it("finishes an in-flight storage write before clearing the signed-out session", async () => {
  const { session, api, storage, changed } = await setup();
  let release!: () => void;
  storage.saveRefreshToken.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  const read = api.getMyPromotion();
  await vi.waitFor(() =>
    expect(storage.saveRefreshToken).toHaveBeenCalledTimes(2),
  );
  const logout = session.logout();
  expect(storage.clearRefreshToken).not.toHaveBeenCalled();
  release();
  await logout;
  await expect(read).rejects.toMatchObject({ status: 401 });
  expect(storage.clearRefreshToken).toHaveBeenCalledOnce();
  expect(changed).toHaveBeenLastCalledWith(null, null);
});

it("signs out and says so once the account is deleted", async () => {
  const { session, storage, changed, request } = await setup();
  request.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await session.deleteAccount({ password: "password123" });
  expect(storage.clearRefreshToken).toHaveBeenCalledOnce();
  expect(changed).toHaveBeenLastCalledWith(null, "Your account was deleted.");
  expect(request).not.toHaveBeenCalledWith(expect.stringMatching(/logout$/), expect.anything());
});

it("says the account was deleted even if another request found the session ended first", async () => {
  const { session, api, changed, request, renew } = await setup(async () => unauthorized());
  let finish!: (value: Response) => void;
  request.mockReturnValueOnce(new Promise<Response>((resolve) => (finish = resolve)));
  const deleting = session.deleteAccount({ password: "password123" });
  await expect(api.getMyPromotion()).rejects.toMatchObject({ status: 401 });
  expect(renew).toHaveBeenCalledOnce();
  finish(new Response(null, { status: 204 }));
  await deleting;
  expect(changed).toHaveBeenLastCalledWith(null, "Your account was deleted.");
});

it("stays signed in when the API refuses to delete the account", async () => {
  const { session, storage, changed, request, renew } = await setup();
  request.mockResolvedValueOnce(
    Response.json({ code: "VALIDATION_ERROR", message: "Current password is incorrect" }, { status: 400 }),
  );
  await expect(session.deleteAccount({ password: "wrong" })).rejects.toThrow("Current password is incorrect");
  expect(renew).not.toHaveBeenCalled();
  expect(storage.clearRefreshToken).not.toHaveBeenCalled();
  expect(changed).toHaveBeenCalledTimes(1);
});

describe("the phone's pushes at sign-out", () => {
  const phone = (address: () => Promise<string | null> = async () => "ExponentPushToken[phone]") => ({
    address,
    stop: vi.fn(async () => {}),
    forget: vi.fn(async () => {}),
  });
  const pushToken = "ExponentPushToken[phone]";

  it("tells the API to stop them on this phone", async () => {
    const push = phone();
    const { session, request } = await setup(undefined, push);
    await session.logout();
    expect(request).toHaveBeenLastCalledWith(
      expect.stringMatching(/logout$/),
      expect.objectContaining({
        body: JSON.stringify({ refreshToken: "refresh-old", pushToken: "ExponentPushToken[phone]" }),
      }),
    );
    expect(push.stop).not.toHaveBeenCalled();
    expect(push.forget).toHaveBeenCalledOnce();
  });

  it("stops them on the phone itself when the API can't be told", async () => {
    const push = phone();
    const { session, request, changed } = await setup(undefined, push);
    request.mockRejectedValueOnce(new TypeError("offline"));
    await session.logout();
    expect(push.stop).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenLastCalledWith(null, null);
  });

  it("leaves the next Player's pushes alone when the API's failure comes late", async () => {
    const push = phone();
    const { session, request } = await setup(undefined, push);
    let fail!: (reason: Error) => void;
    request.mockReturnValueOnce(new Promise<Response>((_, reject) => (fail = reject)));
    const leaving = session.logout();
    await vi.waitFor(() => expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/logout$/), expect.anything()));
    await session.login(credentials);
    fail(new TypeError("offline"));
    await leaving;
    expect(push.stop).not.toHaveBeenCalled();
  });

  it("tells the API to stop them when the session ended by itself", async () => {
    const { api, request } = await setup(async () => unauthorized(), phone());
    await expect(api.getMyPromotion()).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() =>
      expect(request).toHaveBeenLastCalledWith(
        expect.stringMatching(/logout$/),
        expect.objectContaining({ body: JSON.stringify({ refreshToken: "refresh-old", pushToken }) }),
      ),
    );
  });

  it("tries again at the next launch when neither the API nor the phone could stop them", async () => {
    const push = phone();
    const { session, request, storage } = await setup(undefined, push);
    request.mockRejectedValueOnce(new TypeError("offline"));
    push.stop.mockRejectedValueOnce(new Error("offline"));
    await session.logout();
    expect(push.forget).not.toHaveBeenCalled();

    storage.getRefreshToken.mockResolvedValue(null as unknown as string);
    await session.restore();
    await vi.waitFor(() => expect(push.forget).toHaveBeenCalledOnce());
    expect(push.stop).toHaveBeenCalledTimes(2);
  });

  it("still signs out when the phone can't say its address", async () => {
    const { session, request } = await setup(
      undefined,
      phone(async () => {
        throw new Error("locked");
      }),
    );
    await session.logout();
    expect(request).toHaveBeenLastCalledWith(
      expect.stringMatching(/logout$/),
      expect.objectContaining({ body: '{"refreshToken":"refresh-old"}' }),
    );
  });
});
