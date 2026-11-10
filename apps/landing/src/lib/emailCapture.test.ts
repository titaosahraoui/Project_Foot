import { describe, expect, it } from "vitest";
import { submitEmail } from "./emailCapture";

const ENDPOINT = "https://forms.example/f/abc";

type Call = { url: string; init: RequestInit };

/** A stand-in for the hosted form service: records the request and answers with `status`. */
function formService(status: number) {
  const calls: Call[] = [];
  const fetchFn = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300 };
  };
  return { calls, fetchFn };
}

describe("submitEmail", () => {
  it("posts the email and language to the form endpoint as JSON", async () => {
    const service = formService(200);

    const result = await submitEmail({
      endpoint: ENDPOINT,
      email: "  captain@example.com ",
      locale: "fr",
      fetchFn: service.fetchFn,
    });

    expect(result).toBe("success");
    expect(service.calls).toHaveLength(1);
    const [call] = service.calls;
    expect(call!.url).toBe(ENDPOINT);
    expect(call!.init.method).toBe("POST");
    expect(call!.init.headers).toMatchObject({
      Accept: "application/json",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(call!.init.body as string)).toEqual({
      email: "captain@example.com",
      locale: "fr",
    });
  });

  it("reports an error when the form service rejects the email", async () => {
    const service = formService(422);
    const result = await submitEmail({
      endpoint: ENDPOINT,
      email: "captain@example.com",
      locale: "en",
      fetchFn: service.fetchFn,
    });
    expect(result).toBe("error");
  });

  it("reports an error instead of throwing when the network is down", async () => {
    const result = await submitEmail({
      endpoint: ENDPOINT,
      email: "captain@example.com",
      locale: "en",
      fetchFn: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    expect(result).toBe("error");
  });

  it("sends nothing for an address that is not an email", async () => {
    const service = formService(200);
    const result = await submitEmail({
      endpoint: ENDPOINT,
      email: "captain@",
      locale: "en",
      fetchFn: service.fetchFn,
    });
    expect(result).toBe("invalid");

    const noDot = await submitEmail({
      endpoint: ENDPOINT,
      email: "sam smith@examplecom",
      locale: "en",
      fetchFn: service.fetchFn,
    });
    expect(noDot).toBe("invalid");
    expect(service.calls).toHaveLength(0);
  });
});
