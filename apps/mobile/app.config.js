/**
 * Adds to app.json what depends on the environment. A build without these values leaves the part out.
 */
module.exports = ({ config }) => {
  const plugins = [...config.plugins];
  const android = { ...config.android };

  // Registers the address Google's sheet returns to on iPhone.
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (iosClientId) {
    const iosUrlScheme = iosClientId.split(".").reverse().join(".");
    plugins.push(["react-native-nitro-google-signin", { iosUrlScheme }]);
  }

  // The path of Firebase's google-services.json. Without it, an Android phone gets no push address.
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  if (googleServicesFile) android.googleServicesFile = googleServicesFile;

  return { ...config, plugins, android };
};
