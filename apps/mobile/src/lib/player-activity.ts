import { useIsFocused } from "@react-navigation/native";
import { useEffect, useRef } from "react";
import { Keyboard } from "react-native";

/**
 * What the Player is doing on the page in front, for `isQuietMoment`. It lives outside React
 * state because nothing renders from it.
 */

let openThings = 0;
let touchedAt: number | null = null;

/**
 * Says that something on a normal page has the Player's attention while `active`: a dialog, a sheet
 * the navigator doesn't know about, or a form with unsaved changes. Nothing appears over it by
 * itself. It counts only while its page is in front, so an unsaved Lineup left behind on the Team
 * tab holds nothing back on Home. Call it inside a screen.
 */
export function useOccupied(active: boolean): void {
  const counts = useIsFocused() && active;
  useEffect(() => {
    if (!counts) return;
    openThings += 1;
    return () => {
      openThings -= 1;
    };
  }, [counts]);
  // Closing it is a touch the root view can miss, because dialogs draw outside it. Leaving the page isn't.
  useEffect(() => {
    if (active) return noteTouch;
  }, [active]);
}

/**
 * For a dialog or a `Modal` on a page: `useOccupied`, and it closes when the Player leaves the page
 * under it, as opening a push does. Dialogs draw above every page, so it would stay over the next one.
 */
export function useDialogOpen(open: boolean, close: () => void): void {
  useOccupied(open);
  const left = !useIsFocused() && open;
  const latestClose = useRef(close);
  useEffect(() => {
    latestClose.current = close;
  });
  useEffect(() => {
    if (left) latestClose.current();
  }, [left]);
}

export function noteTouch(): void {
  touchedAt = Date.now();
}

export function playerActivity(): { occupied: boolean; touchedAt: number | null } {
  return { occupied: openThings > 0 || Keyboard.isVisible(), touchedAt };
}

let waitStarted = false;

/**
 * The Player did something they now wait for an answer to: published a window, sent or accepted a
 * challenge, or joined a Team. The notifications offer comes only after one (`usePushOffer`).
 */
export function noteWaitStarted(): void {
  waitStarted = true;
}

export function hasWaitStarted(): boolean {
  return waitStarted;
}

/** The offer has come for this wait, or another Player signed in. */
export function forgetWait(): void {
  waitStarted = false;
}
