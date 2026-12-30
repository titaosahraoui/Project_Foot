/**
 * Adds to app.json what depends on the environment. A build without these values leaves the part out.
 */
module.exports = ({ config }) => {
  const plugins = [...config.plugins];
  const ios = { ...config.ios };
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

  // The site's Team links open the app, once the site names this app too (apps/landing/src/lib/appLinks.ts).
  // In lower case: Android compares the host letter by letter.
  const siteUrl = process.env.EXPO_PUBLIC_SITE_URL?.trim().toLowerCase() ?? "";
  const siteHost = /^https:\/\/([^/:]+)/.exec(siteUrl)?.[1];
  if (siteHost) {
    ios.associatedDomains = [`applinks:${siteHost}`];
    android.intentFilters = [
      {
        action: "VIEW",
        autoVerify: true,
        data: ["/join", "/en/join"].map((path) => ({ scheme: "https", host: siteHost, path })),
        category: ["BROWSABLE", "DEFAULT"],
      },
    ];
  }

  return { ...config, plugins, ios, android };
};
