import { describe, expect, it } from "vitest";
import { checkTeamCode, shareableLink, shareWords, teamCodeFromLink, teamCodeProblem } from "./team-link";

const SITE = "https://footconnect.example";
const CODE = "K7M4QX9P";
const NOT_WORKING = "This code doesn't work any more. Check it, or ask the Captain for a new one.";

describe("sharing a Team link", () => {
  it("shares the Join page with the code after a #, and the code to type", () => {
    expect(shareableLink(`${SITE}/`, CODE)).toBe("https://footconnect.example/en/join#K7M4QX9P");
    expect(shareWords("Atlas Hydra FC", CODE, SITE)).toBe(
      "Join Atlas Hydra FC on FootConnect: https://footconnect.example/en/join#K7M4QX9P. Or type the code K7M4-QX9P in the app.",
    );
  });

  it("shares only the code while the build has no site address", () => {
    expect(shareableLink(undefined, CODE)).toBeNull();
    expect(shareWords("Atlas Hydra FC", CODE, undefined)).toBe(
      "Join Atlas Hydra FC on FootConnect: type the code K7M4-QX9P in the app.",
    );
  });
});

describe("teamCodeFromLink", () => {
  it.each([
    "https://footconnect.example/join#K7M4QX9P",
    "https://footconnect.example/en/join#K7M4QX9P",
    "https://footconnect.example/en/join/#k7m4-qx9p",
    "footconnect://join#K7M4QX9P",
    "exp://192.168.1.10:8081/--/join#K7M4QX9P",
    // Some apps make the sentence's full stop part of the link.
    "https://footconnect.example/en/join#K7M4QX9P.",
  ])("reads the code of %s", (url) => {
    expect(teamCodeFromLink(url)).toBe(CODE);
  });

  it.each([
    "exp://192.168.1.10:8081",
    "https://footconnect.example/en/join",
    "https://footconnect.example/en/privacy#K7M4QX9P",
    "https://footconnect.example/rejoin#K7M4QX9P",
    "https://footconnect.example/join#K7M4",
  ])("finds none in %s", (url) => {
    expect(teamCodeFromLink(url)).toBeNull();
  });
});

describe("checkTeamCode", () => {
  it.each(["K7M4-QX9P", " k7m4 qx9p ", "https://footconnect.example/en/join#K7M4QX9P", shareWords("Atlas Hydra FC", CODE, SITE), shareWords("Atlas Hydra FC", CODE, undefined)])(
    "takes %s",
    (typed) => {
      expect(checkTeamCode(typed)).toEqual({ ok: true, input: CODE });
    },
  );

  it("asks for a code when there is none", () => {
    expect(checkTeamCode("  ")).toEqual({ ok: false, problems: [{ field: "code", message: "Enter a Team code like K7M4-QX9P." }] });
  });

  it("says a mistyped code doesn't work, as for an expired one", () => {
    expect(checkTeamCode("K7M4-QX9")).toEqual({ ok: false, problems: [{ field: "code", message: NOT_WORKING }] });
  });
});

describe("teamCodeProblem", () => {
  it("says the same for every code that finds no Team", () => {
    expect(teamCodeProblem({ status: 404 })).toBe(NOT_WORKING);
  });

  it("asks to wait after too many tries", () => {
    expect(teamCodeProblem({ status: 429 })).toBe("Too many tries. Wait a minute.");
  });

  it("never blames the code for a failed connection", () => {
    expect(teamCodeProblem(new TypeError("Network request failed"))).toBe("Check your connection and try again.");
    expect(teamCodeProblem({ status: 500 })).toBe("Check your connection and try again.");
  });
});
