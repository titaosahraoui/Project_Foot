import { ScreenState } from "@/components/screen";
import { Text } from "@/components/ui/text";
import type { AuthUser, City, Coordinates } from "@footconnect/shared";
import { View } from "react-native";
import { useOpenCities } from "../../lib/use-open-cities";
import { cityTiles, toggleCity } from "../../lib/where-you-play";
import { CityTiles } from "./CityTiles";
import { MyLocation } from "./MyLocation";

/**
 * The cities a Player plays in, then "Use my location": the same part in "Where do you play?" and
 * in Edit profile. The form that holds it saves both. With an API from before cities there are no
 * tiles, only the location.
 */
export function WhereYouPlayFields({
  profile,
  cities,
  onCitiesChange,
  location,
  onLocationChange,
  error,
}: {
  /** What is saved now. */
  profile: Pick<AuthUser, "lat" | "lng">;
  cities: readonly City[] | undefined;
  onCitiesChange: (cities: City[]) => void;
  /** Found (or removed, null) since the form opened. Undefined for no change. */
  location: Coordinates | null | undefined;
  onLocationChange: (location: Coordinates | null) => void;
  error?: string;
}) {
  const openCities = useOpenCities(cities !== undefined);
  const saved = profile.lat !== null && profile.lng !== null ? { lat: profile.lat, lng: profile.lng } : null;
  return (
    <View style={{ gap: 16 }}>
      {cities ? (
        <View style={{ gap: 8 }}>
          {openCities.data ? (
            <CityTiles
              tiles={cityTiles(openCities.data.openCities, cities)}
              onToggle={(city) => onCitiesChange(toggleCity(cities, city))}
            />
          ) : openCities.isError ? (
            <ScreenState state="error" onRetry={() => void openCities.refetch()} />
          ) : (
            <ScreenState state="loading" />
          )}
          <View accessibilityLiveRegion="polite" collapsable={false} className={error ? undefined : "-mt-2"}>
            {error ? <Text className="text-destructive text-sm">{error}</Text> : null}
          </View>
        </View>
      ) : null}
      <MyLocation
        position={location === undefined ? saved : location}
        // Removing one that was never saved leaves nothing to save.
        unsaved={location !== undefined && (location !== null || saved !== null)}
        cities={cities ?? []}
        onChange={onLocationChange}
      />
    </View>
  );
}
