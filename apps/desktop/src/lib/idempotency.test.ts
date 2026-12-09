import { describe, expect, it } from "vitest";
import { createCommandKeys, generateIdempotencyKey } from "./idempotency";

describe("generateIdempotencyKey", () => {
  it("uses crypto.randomUUID when the runtime has it", () => {
    expect(generateIdempotencyKey({ randomUUID: () => "uuid-1" })).toBe("uuid-1");
  });

  it("falls back to a unique non-UUID key when randomUUID is missing", () => {
    const a = generateIdempotencyKey(null);
    const b = generateIdempotencyKey({});
    expect(a).toMatch(/^key_\d+_[a-z0-9]+$/);
    expect(a).not.toBe(b);
  });

  it("returns a UUID in this runtime", () => {
    expect(generateIdempotencyKey()).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("createCommandKeys", () => {
  it("returns the same key for a command until it is settled (a retry replays it)", () => {
    const keys = createCommandKeys();
    const first = keys.keyFor("confirm:b1");
    expect(keys.keyFor("confirm:b1")).toBe(first);
  });

  it("keeps commands apart", () => {
    const keys = createCommandKeys();
    expect(keys.keyFor("confirm:b1")).not.toBe(keys.keyFor("confirm:b2"));
  });

  it("issues a new key once settled", () => {
    const keys = createCommandKeys();
    const first = keys.keyFor("cancel");
    keys.settle("cancel");
    expect(keys.keyFor("cancel")).not.toBe(first);
  });
});
