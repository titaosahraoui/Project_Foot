import {
  BarlowCondensed_400Regular,
  BarlowCondensed_500Medium,
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold,
  BarlowCondensed_700Bold_Italic,
} from "@expo-google-fonts/barlow-condensed";
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_700Bold,
} from "@expo-google-fonts/archivo";
import {
  ArchivoNarrow_500Medium,
  ArchivoNarrow_700Bold,
} from "@expo-google-fonts/archivo-narrow";
import { FONT } from "./font-names";

/** Passed to useFonts() in App.tsx. Keys double as the fontFamily strings in styles. */
export const fontMap = {
  // Barlow Condensed (Headlines / Titles / Scoreboards)
  BarlowCondensed_400Regular,
  BarlowCondensed_500Medium,
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold,
  BarlowCondensed_700Bold_Italic,

  // JetBrains Mono (Stats / Elo / Metrics / Distances / Timers)
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,

  // Inter (Body / UI / Multilingual descriptions)
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,

  // Archivo backward compatibility
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_700Bold,
  ArchivoNarrow_500Medium,
  ArchivoNarrow_700Bold,
};

/**
 * Stitch Pitch Dark Kinetic Font Family constants.
 */
export const fontFamily = {
  // Headlines (Barlow Condensed)
  display: "BarlowCondensed_800ExtraBold",
  headline: FONT.heading,
  headlineItalic: "BarlowCondensed_700Bold_Italic",
  headlineSemi: "BarlowCondensed_600SemiBold",

  // Body (Inter)
  body: FONT.sans,
  bodyMedium: FONT.sansMedium,
  bodySemiBold: FONT.sansSemibold,
  bodyBold: FONT.sansBold,
  label: FONT.sansSemibold,

  // Stats / Data (JetBrains Mono)
  stats: "JetBrainsMono_700Bold",
  statsRegular: "JetBrainsMono_400Regular",

  // Legacy mappings for existing screens
  sans: FONT.sans,
  sansMedium: FONT.sansMedium,
  sansSemibold: FONT.sansSemibold,
  sansBold: FONT.sansBold,
  condensed: FONT.heading,
  condensedBold: "BarlowCondensed_800ExtraBold",
} as const;
