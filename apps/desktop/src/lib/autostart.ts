import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";

/**
 * "Start with Windows", in Settings. Windows keeps this one, not the app: it can also be turned off in
 * Windows' own startup settings, so it is read each time. The only place that reaches the plugin.
 */
export const autostart = {
  isEnabled,
  /** Answers what Windows holds afterwards. */
  async set(enabled: boolean): Promise<boolean> {
    await (enabled ? enable() : disable());
    return isEnabled();
  },
};
