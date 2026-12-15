import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { Linking, Platform, View } from "react-native";
import { mapsUrl, radiusWords } from "../../lib/place-words";

function mapsPlatform(): "ios" | "android" | "web" {
  return Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
}

/** "Within 10 km", with Open in Maps on the approximate area the Teams agreed to play in. */
function AgreedArea({ radiusKm, area }: { radiusKm: number; area: { lat: number; lng: number } }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className="text-foreground text-base">{radiusWords(radiusKm)}</Text>
      <Button
        variant="link"
        className="h-auto min-h-11 px-0"
        accessibilityLabel="Open the agreed area in Maps"
        onPress={() => void Linking.openURL(mapsUrl({ label: "Agreed area", lat: area.lat, lng: area.lng }, mapsPlatform()))}
      >
        <Text>Open in Maps</Text>
      </Button>
    </View>
  );
}

export { AgreedArea };
