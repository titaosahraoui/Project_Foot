import { FormField, type InputRef } from "@/components/forms";
import { Input } from "@/components/ui/input";
import type * as React from "react";
import { View } from "react-native";

/** The Player's area as latitude and longitude, side by side, each with its own problem. */
export function ProfileLocationFields({
  latitude,
  longitude,
  latitudeError,
  longitudeError,
  latitudeRef,
  longitudeRef,
  onLatitudeChange,
  onLongitudeChange,
}: {
  latitude: string;
  longitude: string;
  latitudeError?: string;
  longitudeError?: string;
  latitudeRef?: React.Ref<InputRef>;
  longitudeRef?: React.Ref<InputRef>;
  onLatitudeChange: (value: string) => void;
  onLongitudeChange: (value: string) => void;
}) {
  return (
    <View className="flex-row gap-3">
      <View className="flex-1">
        <FormField label="Latitude" nativeID="profile-latitude" optional error={latitudeError}>
          <Input
            ref={latitudeRef}
            value={latitude}
            onChangeText={onLatitudeChange}
            aria-labelledby="profile-latitude"
            accessibilityLabel="Latitude"
            aria-invalid={Boolean(latitudeError)}
            className={latitudeError ? "border-destructive" : undefined}
            keyboardType="numbers-and-punctuation"
          />
        </FormField>
      </View>
      <View className="flex-1">
        <FormField label="Longitude" nativeID="profile-longitude" optional error={longitudeError}>
          <Input
            ref={longitudeRef}
            value={longitude}
            onChangeText={onLongitudeChange}
            aria-labelledby="profile-longitude"
            accessibilityLabel="Longitude"
            aria-invalid={Boolean(longitudeError)}
            className={longitudeError ? "border-destructive" : undefined}
            keyboardType="numbers-and-punctuation"
          />
        </FormField>
      </View>
    </View>
  );
}
