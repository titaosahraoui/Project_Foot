import { BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";

/**
 * Passed to useFonts() in App.tsx. Inter for reading, one weight per family because Android
 * needs one family per weight, and Barlow Condensed only for a tab's large title and the
 * wordmark. The keys are the family names in `FONT` (font-names.ts).
 */
export const fontMap = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  BarlowCondensed_700Bold,
};
