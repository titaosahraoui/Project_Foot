/**
 * Google's library goes only into builds that have its client IDs. The others leave its native part
 * out, and the app greys out the Google button (`src/lib/google-sheet.ts`).
 */
const web = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const ios = web && process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

const platforms = { ...(web ? {} : { android: null }), ...(ios ? {} : { ios: null }) };

module.exports = {
  dependencies: {
    "react-native-nitro-google-signin": { platforms },
    "react-native-nitro-modules": { platforms },
  },
};
