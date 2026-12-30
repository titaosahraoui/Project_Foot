import { pushDataSchema, type PushData } from "@footconnect/shared";
import { resolveNotificationDeepLink } from "./notification-center";
import type { PushPhone } from "./push";
import { pageKind } from "./quiet-moment";
import type { SharedPage } from "./shared-pages";

/** What opening a push does to the app. */
interface AppPages {
  front: () => { name: string; params?: object } | undefined;
  /** Opens the page on top of the tab in front. */
  open: (screen: SharedPage, params?: Record<string, unknown>) => void;
  openInbox: () => void;
  closeSheet: () => void;
  /** Loads the page in front again. */
  refresh: () => void;
  markRead: (notificationId: string) => void;
}

/** "Where do you play?" stays until it's answered. */
export const canOpenOver = (page: string | undefined) => {
  const kind = pageKind(page);
  return kind !== null && kind !== "signIn" && page !== "WhereYouPlay";
};

/** The Booking review is a sheet too, though its kind is `booking`. */
export const isSheet = (page: string | undefined) => pageKind(page) === "sheet" || page === "BookingReview";

const isSame = (a: object = {}, b: object = {}) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/**
 * Opens the page of a push the Player tapped: the page its Inbox card opens. It waits for the app's
 * first page, and for sign-in, and then opens only for the account the push was sent to. The page
 * says itself when it can't load, so nothing is asked of the API first.
 */
export function watchOpenedPushes(onOpened: PushPhone["onOpened"], app: AppPages) {
  let playerId: string | null = null;
  let waiting: PushData | null = null;

  const openWaiting = () => {
    const front = app.front();
    if (!waiting || !playerId || !canOpenOver(front?.name)) return;
    const push = waiting;
    waiting = null;
    if (push.recipientUserId !== playerId) return;

    app.markRead(push.notificationId);
    const link = resolveNotificationDeepLink(push);
    if (front?.name === link?.screen && isSame(front?.params, link?.params)) return app.refresh();
    if (isSheet(front?.name)) app.closeSheet();
    if (link) app.open(link.screen, link.params);
    else app.openInbox();
  };

  const stop = onOpened((data) => {
    const push = pushDataSchema.safeParse(data).data;
    if (!push) return;
    waiting = push;
    openWaiting();
  });

  return {
    stop,
    changePage: openWaiting,
    changePlayer(id: string | null) {
      playerId = id;
      // The next account must not find what this one left.
      if (id && waiting && waiting.recipientUserId !== id) waiting = null;
      openWaiting();
    },
  };
}
