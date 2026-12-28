import { sendNotification } from "@tauri-apps/plugin-notification";

/**
 * Shows an alert from Windows, over whatever app is open. The only file that reaches the
 * notification plugin. Don't write "click here": Windows reports a click only while the alert is on
 * screen, and nothing listens for it. In `tauri dev` the alert carries PowerShell's name.
 */
export function showWindowsAlert({ title, body }: { title: string; body: string }): void {
  sendNotification({ title, body });
}
