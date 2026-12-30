import { describe, expect, it } from "vitest";
import { formatTeamCode, openAppUrl, teamCodeFromHash } from "./teamCode";

describe("teamCodeFromHash", () => {
  it.each(["#K7M4QX9P", "#k7m4qx9p", "#K7M4-QX9P", "#K7M4QX9P."])("reads the code in %s", (hash) => {
    expect(teamCodeFromHash(hash)).toBe("K7M4QX9P");
  });

  it.each(["", "#", "#main", "#K7M4QX9", "#K7M4QX9PA", "#K7M4QX9O", "#<b>K7M4QX9P</b>"])(
    "finds no code in %j",
    (hash) => {
      expect(teamCodeFromHash(hash)).toBeNull();
    },
  );
});

describe("a Team code", () => {
  it("is shown in two halves", () => {
    expect(formatTeamCode("K7M4QX9P")).toBe("K7M4-QX9P");
  });

  it("opens the app with the address it answers", () => {
    expect(openAppUrl("K7M4QX9P")).toBe("footconnect://join#K7M4QX9P");
  });
});
