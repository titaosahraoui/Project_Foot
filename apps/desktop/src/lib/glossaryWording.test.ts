import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * GLOSSARY.md wording, checked across every source file: the words the dashboard must never use.
 * The generated route tree and the shadcn primitives are not ours to word, so they are skipped.
 */
const srcDir = fileURLToPath(new URL("..", import.meta.url));
const SKIPPED = ["routeTree.gen.ts", "components/ui/"];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(fullPath);
    const isSource = /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.");
    return isSource ? [fullPath] : [];
  });
}

const files = sourceFiles(srcDir)
  .map((file) => ({ file, relative: path.relative(srcDir, file).split(path.sep).join("/") }))
  .filter(({ relative }) => !SKIPPED.some((skipped) => relative.startsWith(skipped)));

function filesMatching(pattern: RegExp): string[] {
  return files.filter(({ file }) => pattern.test(fs.readFileSync(file, "utf8"))).map(({ relative }) => relative);
}

describe("GLOSSARY wording sweep", () => {
  it("scans the app's source files", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it("never says 'reservation' (use Booking)", () => {
    expect(filesMatching(/reservation/i)).toEqual([]);
  });

  it("never prices by the hour ('/hr'): Game Options have fixed prices", () => {
    expect(filesMatching(/\/ ?hr\b/i)).toEqual([]);
  });

  it("never says 'per slot'", () => {
    expect(filesMatching(/per[- ]slot/i)).toEqual([]);
  });

  it("never says 'squad' (use Team)", () => {
    expect(filesMatching(/\bsquads?\b/i)).toEqual([]);
  });

  it("never says 'arena' (use Pitch or Pitch Owner)", () => {
    expect(filesMatching(/\barenas?\b/i)).toEqual([]);
  });

  it("never says 'availability rules' (use Operating Hours)", () => {
    expect(filesMatching(/availability rules/i)).toEqual([]);
  });
});
