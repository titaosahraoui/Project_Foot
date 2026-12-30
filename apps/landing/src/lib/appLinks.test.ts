import { describe, expect, it } from "vitest";
import { appLinkFiles } from "./appLinks";

const FINGERPRINT = Array(32).fill("AB").join(":");
const OTHER_FINGERPRINT = Array(32).fill("0F").join(":");

/** The files by path, with their JSON read. */
function filesFor(env: Record<string, string>) {
  return Object.fromEntries(
    appLinkFiles(env).map(({ file, content }) => [file, JSON.parse(content) as unknown]),
  );
}

describe("appLinkFiles", () => {
  it("writes nothing until a phone's app is configured", () => {
    expect(filesFor({ VITE_APPLE_TEAM_ID: "", VITE_ANDROID_FINGERPRINTS: " " })).toEqual({});
  });

  it("lets the iPhone app open the Join pages, only when the link has a code", () => {
    expect(filesFor({ VITE_APPLE_TEAM_ID: "TEAM123456" })).toEqual({
      ".well-known/apple-app-site-association": {
        applinks: {
          details: [
            {
              appIDs: ["TEAM123456.com.footconnect.mobile"],
              components: [
                { "/": "/join", "#": "?*" },
                { "/": "/en/join", "#": "?*" },
              ],
            },
          ],
        },
      },
    });
  });

  it("trusts every Android signing key it is given, as the consoles print them", () => {
    const env = { VITE_ANDROID_FINGERPRINTS: `${FINGERPRINT.toLowerCase()}, ${OTHER_FINGERPRINT}` };
    expect(filesFor(env)).toEqual({
      ".well-known/assetlinks.json": [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: "com.footconnect.mobile",
            sha256_cert_fingerprints: [FINGERPRINT, OTHER_FINGERPRINT],
          },
        },
      ],
    });
  });

  it.each([
    ["VITE_APPLE_TEAM_ID", "com.footconnect.mobile"],
    // A SHA-1 fingerprint, which the same consoles show beside the right one.
    ["VITE_ANDROID_FINGERPRINTS", Array(20).fill("AB").join(":")],
  ])("stops the build on a wrong %s, which phones would ignore in silence", (name, value) => {
    expect(() => appLinkFiles({ [name]: value })).toThrow(name);
  });
});
