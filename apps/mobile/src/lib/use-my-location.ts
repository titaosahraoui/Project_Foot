import type { Coordinates } from "@footconnect/shared";
import * as React from "react";
import { AppState } from "react-native";
import { afterReturning, findMyLocation, type LocationStatus } from "./my-location";
import { phoneLocation } from "./phone-location";

/** "Use my location" on a screen. Nothing is asked or read until `find`, which only a tap calls. */
export function useMyLocation(onFound: (position: Coordinates) => void) {
  const [status, setStatus] = React.useState<LocationStatus>("idle");
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const find = async () => {
    if (status === "finding") return;
    setStatus("finding");
    const result = await findMyLocation(phoneLocation);
    if (!mounted.current) return;
    if ("found" in result) {
      setStatus("idle");
      onFound(result.found);
    } else {
      setStatus(result.problem);
    }
  };

  // The Player may have changed it in the phone's settings.
  React.useEffect(() => {
    if (status !== "refusedForGood" && status !== "servicesOff") return;
    let current = true;
    const app = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void afterReturning(status, phoneLocation).then((next) => {
        if (current) setStatus(next);
      });
    });
    return () => {
      current = false;
      app.remove();
    };
  }, [status]);

  return { status, find, reset: () => setStatus("idle") };
}
