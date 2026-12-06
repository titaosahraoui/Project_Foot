import { describe, expect, it } from "vitest";
import { createCredentialStore, credentialAccount } from "./credentials";

describe("credentialAccount", () => {
  it("keys the stored token by the API host, port included", () => {
    expect(credentialAccount("http://localhost:4000")).toBe("localhost:4000");
    expect(credentialAccount("https://api.footconnect.dz")).toBe("api.footconnect.dz");
    expect(credentialAccount("https://test.footconnect.dz/")).toBe("test.footconnect.dz");
  });
});

describe("createCredentialStore", () => {
  function recordingStore(answer: unknown = null) {
    const calls: { command: string; args: unknown }[] = [];
    const store = createCredentialStore("http://localhost:4000", async (command, args) => {
      calls.push({ command, args });
      return answer;
    });
    return { store, calls };
  }

  it("reads the token for this API host", async () => {
    const { store, calls } = recordingStore("stored-token");

    await expect(store.get()).resolves.toBe("stored-token");
    expect(calls).toEqual([
      { command: "get_refresh_token", args: { account: "localhost:4000" } },
    ]);
  });

  it("reports no token as null", async () => {
    const { store } = recordingStore(null);

    await expect(store.get()).resolves.toBeNull();
  });

  it("saves and deletes the token for this API host", async () => {
    const { store, calls } = recordingStore();

    await store.set("new-token");
    await store.delete();

    expect(calls).toEqual([
      { command: "set_refresh_token", args: { account: "localhost:4000", token: "new-token" } },
      { command: "delete_refresh_token", args: { account: "localhost:4000" } },
    ]);
  });
});
