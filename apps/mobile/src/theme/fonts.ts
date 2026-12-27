import { BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";

/**
 * Passed to useFonts() in App.tsx. Inter for reading, one weight per family because Android
 * needs one family per weight, and Barlow Condensed only for a tab's large title and the
 * wordmark. Google Sans is only for Google's sign-in button, as Google requires.
 * The keys are the family names in `FONT` (font-names.ts).
 */
export const fontMap = {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  BarlowCondensed_700Bold,
  // Google Sans under the Open Font License, cut down to basic Latin: the whole font is 2 MB.
  GoogleSans_500Medium: require("../../assets/GoogleSans_500Medium.ttf"),
};
