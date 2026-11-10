import { describe, expect, it } from "vitest";
import { readConfig, whatsappUrl } from "./config";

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
