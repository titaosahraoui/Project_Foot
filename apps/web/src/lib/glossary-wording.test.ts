import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

function getAllFiles(dir: string, extList: string[]): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getAllFiles(fullPath, extList));
    } else if (extList.some((ext) => entry.name.endsWith(ext))) {
      // Exclude test files themselves
      if (!entry.name.includes(".test.")) {
        files.push(fullPath);
      }
    }
  }
  return files;
}

describe("GLOSSARY wording sweep", () => {
  const srcDir = path.resolve(__dirname, "..");
  const files = getAllFiles(srcDir, [".tsx", ".ts"]);

  it("has no occurrences of 'reservation' in web source files", () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (content.toLowerCase().includes("reservation")) {
        violations.push(path.relative(srcDir, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it("has no occurrences of '/hr' or '/ hr' in web source files", () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (/\/ ?hr\b/i.test(content)) {
        violations.push(path.relative(srcDir, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it("has no occurrences of 'per slot' in web source files", () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (/per[- ]slot/i.test(content)) {
        violations.push(path.relative(srcDir, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it("has no occurrences of 'squad' (use 'Team') in web source files", () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (/\bsquads?\b/i.test(content)) {
        violations.push(path.relative(srcDir, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it("has no occurrences of 'arena' (use 'Pitch' or 'Pitch Owner') in UI text", () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (/\barenas?\b/i.test(content)) {
        violations.push(path.relative(srcDir, file));
      }
    }
    expect(violations).toEqual([]);
  });

  it("has no occurrences of 'availability rules' in UI text (use 'Operating Hours')", () => {
    const violations: string[] = [];
    for (const file of files) {
      // Exclude technical schema / route redirect files (portable across POSIX and Windows)
      const normalizedPath = file.replace(/\\/g, "/");
      if (
        normalizedPath.includes("availability/page.tsx") ||
        normalizedPath.includes("AvailabilityRuleEditor.tsx")
      ) {
        continue;
      }
      const content = fs.readFileSync(file, "utf8");
      if (/availability rules/i.test(content)) {
        violations.push(path.relative(srcDir, file));
      }
    }
    expect(violations).toEqual([]);
  });
});
