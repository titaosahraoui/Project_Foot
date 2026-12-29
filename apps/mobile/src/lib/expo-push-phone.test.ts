import { afterEach, describe, expect, it, vi } from "vitest";
import { expoPushPhone } from "./expo-push-phone";

const platform = vi.hoisted(() => ({ OS: "android" }));
vi.mock("react-native", () => ({ Platform: platform }));
vi.mock("expo-constants", () => ({ default: { expoConfig: { extra: { eas: { projectId: "project" } } } } }));

afterEach(() => {
  platform.OS = "android";
});

/** The part of expo-notifications the app uses, behaving as its documentation says. */
function fakeLibrary({ launchedBy = null as object | null } = {}) {
  const steps: string[] = [];
  let deviceToken = "device-1";
  let last = launchedBy;
  let tokenListener: ((token: { data: string }) => void) | undefined;
  let responseListener: ((response: object) => void) | undefined;
  const library = {
    AndroidImportance: { HIGH: 6, LOW: 4 },
    DEFAULT_ACTION_IDENTIFIER: "default-action",
    setNotificationHandler: vi.fn(),
    setNotificationChannelAsync: vi.fn(async (id: string) => void steps.push(`channel ${id}`)),
    requestPermissionsAsync: vi.fn(async () => {
      steps.push("prompt");
      return { granted: true, canAskAgain: true, status: "granted" };
    }),
    getExpoPushTokenAsync: vi.fn(async (_options: { projectId?: string }) => {
      steps.push("token");
      // Asking for the token tells the listener too.
      tokenListener?.({ data: deviceToken });
      return { type: "expo", data: "ExponentPushToken[phone]" };
    }),
    addPushTokenListener: (listener: typeof tokenListener) => {
      tokenListener = listener;
      return { remove: vi.fn() };
    },
    addNotificationResponseReceivedListener: (listener: typeof responseListener) => {
      responseListener = listener;
      return { remove: vi.fn() };
    },
    setAutoServerRegistrationEnabledAsync: vi.fn(async (on: boolean) => void steps.push(`renews itself: ${on}`)),
    unregisterForNotificationsAsync: vi.fn(async () => void steps.push("unregister")),
    getLastNotificationResponse: () => last,
    clearLastNotificationResponse: () => {
      last = null;
    },
  };
  return {
    phone: expoPushPhone(library as unknown as Parameters<typeof expoPushPhone>[0]),
    library,
    steps,
    tap: (response: object) => responseListener?.(response),
    rollToken(next: string) {
      deviceToken = next;
      tokenListener?.({ data: next });
    },
  };
}

const response = (data: object, { identifier = "push-1", date = 1, action = "default-action" } = {}) => ({
  actionIdentifier: action,
  notification: { date, request: { identifier, content: { data } } },
});

describe("a phone with expo-notifications", () => {
  it("has its Android channels before it asks the Player, and before it asks for its address", async () => {
    const asking = fakeLibrary();
    await asking.phone.ask();
    expect(asking.steps).toEqual(["channel default", "channel quiet", "prompt"]);

    const registering = fakeLibrary();
    expect(await registering.phone.address()).toBe("ExponentPushToken[phone]");
    expect(registering.steps).toEqual(["channel default", "channel quiet", "token"]);
    expect(registering.library.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: "project" });
  });

  it("creates no channels on an iPhone", async () => {
    platform.OS = "ios";
    const { phone, steps } = fakeLibrary();
    await phone.ask();
    expect(steps).toEqual(["prompt"]);
  });

  it("covers nothing on the screen while the app is open", async () => {
    const { library } = fakeLibrary();
    const [handler] = library.setNotificationHandler.mock.calls[0]!;
    expect(await handler.handleNotification()).toMatchObject({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
    });
  });

  it("stops for good, though the library registers again by itself at the next launch", async () => {
    const { phone, steps } = fakeLibrary();
    await phone.stop();
    expect(steps).toEqual(["renews itself: false", "unregister"]);
  });

  it("says when the address changed, and never because it was asked for", async () => {
    const { phone, rollToken } = fakeLibrary();
    // Registers again on every change, as the app does.
    const changed = vi.fn(() => void phone.address());
    phone.onNewAddress(changed);
    await phone.address();
    await phone.address();
    expect(changed).not.toHaveBeenCalled();
    rollToken("device-2");
    await vi.waitFor(() => expect(changed).toHaveBeenCalledOnce());
    await phone.address();
    expect(changed).toHaveBeenCalledOnce();
  });

  it("gives the push that started the app once, though the phone reports it twice", () => {
    const launch = response({ n: 1 });
    const { phone, tap } = fakeLibrary({ launchedBy: launch });
    const opened = vi.fn();
    phone.onOpened(opened);
    tap(launch);
    expect(opened.mock.calls).toEqual([[{ n: 1 }]]);
  });

  it("gives every later tap, also on the same push sent again", () => {
    const { phone, tap } = fakeLibrary();
    const opened = vi.fn();
    phone.onOpened(opened);
    tap(response({ n: 1 }));
    tap(response({ n: 1 }, { date: 2 }));
    tap(response({ n: 2 }, { identifier: "push-2", action: "dismissed" }));
    expect(opened).toHaveBeenCalledTimes(2);
  });
});
