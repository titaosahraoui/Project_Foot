import * as Location from "expo-location";
import type { Phone } from "./my-location";

/**
 * The phone behind "Use my location". Low accuracy is about a kilometre, which is what we keep.
 * The app build asks for approximate location only (`expo-location` in app.json); Expo Go doesn't
 * read that, and may offer precise location.
 */
export const phoneLocation: Phone = {
  servicesOn: () => Location.hasServicesEnabledAsync(),
  ask: () => Location.requestForegroundPermissionsAsync(),
  permission: () => Location.getForegroundPermissionsAsync(),
  async position() {
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
    return { lat: coords.latitude, lng: coords.longitude };
  },
};
