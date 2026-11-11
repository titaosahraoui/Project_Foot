import { describe, expect, it } from "vitest";
import { ownerContactLinks, playerCta, readConfig, whatsappUrl } from "./config";

describe("readConfig", () => {
  it("defaults to the coming-soon state with nothing configured", () => {
    expect(readConfig({})).toEqual({
      appLive: false,
      appStoreUrl: null,
      playStoreUrl: null,
      formEndpoint: null,
      whatsappNumber: null,
      contactEmail: null,
    });
  });

  it("treats blank values as missing", () => {
    const config = readConfig({
      VITE_FORM_ENDPOINT: "  ",
      VITE_WHATSAPP_NUMBER: "",
      VITE_APP_LIVE: "",
    });
    expect(config.formEndpoint).toBeNull();
    expect(config.whatsappNumber).toBeNull();
    expect(config.appLive).toBe(false);
  });

  it("turns the app live only on an explicit true", () => {
    expect(readConfig({ VITE_APP_LIVE: "TRUE" }).appLive).toBe(true);
    expect(readConfig({ VITE_APP_LIVE: "1" }).appLive).toBe(false);
  });

  it("keeps only the digits of the WhatsApp number", () => {
    expect(readConfig({ VITE_WHATSAPP_NUMBER: "+213 555 00 00 00" }).whatsappNumber).toBe(
      "213555000000",
    );
  });
});

describe("whatsappUrl", () => {
  it("encodes the prefilled message", () => {
    expect(whatsappUrl("213555000000", "Bonjour, j'ai un terrain")).toBe(
      "https://wa.me/213555000000?text=Bonjour%2C%20j'ai%20un%20terrain",
    );
  });
});

describe("playerCta", () => {
  const base = readConfig({});

  it("captures emails while the app is not in the stores", () => {
    const config = { ...base, formEndpoint: "https://forms.example/f/abc" };
    expect(playerCta(config)).toEqual({
      kind: "emailCapture",
      endpoint: "https://forms.example/f/abc",
    });
  });

  it("shows store badges once the app is live, for each store that has a link", () => {
    const config = {
      ...base,
      appLive: true,
      formEndpoint: "https://forms.example/f/abc",
      playStoreUrl: "https://play.example/footconnect",
    };
    expect(playerCta(config)).toEqual({
      kind: "stores",
      appStoreUrl: null,
      playStoreUrl: "https://play.example/footconnect",
    });
  });

  it("keeps capturing emails when the app is marked live but no store link is set", () => {
    const config = { ...base, appLive: true, formEndpoint: "https://forms.example/f/abc" };
    expect(playerCta(config).kind).toBe("emailCapture");
  });

  it("only announces the launch when there is nowhere to send an email", () => {
    expect(playerCta(base)).toEqual({ kind: "comingSoon" });
    expect(playerCta({ ...base, appLive: true })).toEqual({ kind: "comingSoon" });
  });
});

describe("ownerContactLinks", () => {
  const base = readConfig({});
  const text = { message: "Bonjour, j'ai un terrain", subject: "Accès FootConnect" };

  it("puts WhatsApp first and email second", () => {
    const config = { ...base, whatsappNumber: "213555000000", contactEmail: "hello@example.com" };
    expect(ownerContactLinks(config, text)).toEqual([
      {
        channel: "whatsapp",
        href: "https://wa.me/213555000000?text=Bonjour%2C%20j'ai%20un%20terrain",
      },
      {
        channel: "email",
        href: "mailto:hello@example.com?subject=Acc%C3%A8s%20FootConnect",
      },
    ]);
  });

  it("leaves out a channel that is not configured", () => {
    const emailOnly = { ...base, contactEmail: "hello@example.com" };
    expect(ownerContactLinks(emailOnly, text).map((link) => link.channel)).toEqual(["email"]);
    expect(ownerContactLinks(base, text)).toEqual([]);
  });
});
