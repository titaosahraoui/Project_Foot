import { describe, expect, it } from "vitest";
import { commandKeys } from "./idempotency";

describe("the key of a command", () => {
  it("stays the same while the same request is sent again, so a lost answer can't do it twice", () => {
    const { keyFor } = commandKeys();
    const key = keyFor({ name: "Kouba Cup", places: 8 });
    expect(keyFor({ name: "Kouba Cup", places: 8 })).toBe(key);
    expect(keyFor({ name: "Kouba Cup", places: 16 })).not.toBe(key);
  });

  it("is new once the command has had its answer", () => {
    const { keyFor, settle } = commandKeys();
    const key = keyFor("accept");
    settle();
    expect(keyFor("accept")).not.toBe(key);
  });
});
