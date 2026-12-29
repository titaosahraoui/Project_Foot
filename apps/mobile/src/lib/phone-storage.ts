import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// expo-secure-store is native-only. On web we fall back to localStorage
// (fine for a dev preview; not used on the real iOS/Android targets).
const isWeb = Platform.OS === "web";

interface WebStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const webStore = (globalThis as { localStorage?: WebStore }).localStorage;

/** One text value kept on this phone. */
export function phoneStorage(key: string) {
  return {
    async save(value: string): Promise<void> {
      if (isWeb) webStore?.setItem(key, value);
      else await SecureStore.setItemAsync(key, value);
    },
    async read(): Promise<string | null> {
      return isWeb ? (webStore?.getItem(key) ?? null) : SecureStore.getItemAsync(key);
    },
    async clear(): Promise<void> {
      if (isWeb) webStore?.removeItem(key);
      else await SecureStore.deleteItemAsync(key);
    },
  };
}
