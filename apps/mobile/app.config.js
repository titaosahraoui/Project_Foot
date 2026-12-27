/**
 * Adds to app.json what depends on the environment: Google's plugin, which registers the address
 * Google's sheet returns to on iPhone. It needs the iOS client ID, so a build without one goes without.
 */
module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!iosClientId) return config;
  const iosUrlScheme = iosClientId.split(".").reverse().join(".");
  return { ...config, plugins: [...config.plugins, ["react-native-nitro-google-signin", { iosUrlScheme }]] };
};
