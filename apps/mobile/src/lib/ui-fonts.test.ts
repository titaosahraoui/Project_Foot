import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const uiDir = join(__dirname, "../components/ui");
const noUi = !existsSync(uiDir);

function uiSource(file: string): string {
  return readFileSync(join(uiDir, file), "utf8");
}

function uiSources(): [string, string][] {
  return readdirSync(uiDir)
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => [file, uiSource(file)]);
}

describe("generated components in src/components/ui", () => {
  it.skipIf(noUi)("uses Inter's family classes instead of weight classes", () => {
    for (const [file, source] of uiSources()) {
      expect(source, file).not.toMatch(/\bfont-(thin|light|normal|medium|semibold|bold|extrabold|black)\b/);
    }
  });
  it.skipIf(noUi)("sets Inter on the components that render text without a weight", () => {
    for (const file of ["text.tsx", "input.tsx", "textarea.tsx"]) {
      expect(uiSource(file), file).toMatch(/\bfont-sans\b(?!-)/);
    }
  });
  it.skipIf(noUi)("sets Inter on the Select and dialog text that doesn't go through text.tsx", () => {
    // SelectValue, SelectLabel and SelectItem's ItemText; DialogDescription; AlertDialogDescription.
    // Later ui:add runs write these files.
    for (const [file, count] of [["select.tsx", 3], ["dialog.tsx", 1], ["alert-dialog.tsx", 1]] as const) {
      if (existsSync(join(uiDir, file))) {
        expect(uiSource(file).match(/\bfont-sans\b(?!-)/g) ?? [], file).toHaveLength(count);
      }
    }
  });
});

describe("scripts/ui-fonts.mjs", () => {
  function rewrite(classes: string): string {
    const dir = mkdtempSync(join(tmpdir(), "ui-fonts-"));
    writeFileSync(join(dir, "sample.tsx"), `const c = '${classes}';\n`);
    execFileSync("node", [join(__dirname, "../../scripts/ui-fonts.mjs"), dir]);
    return readFileSync(join(dir, "sample.tsx"), "utf8").match(/'(.*)'/)![1];
  }
  it("turns weights into Inter's family classes", () => {
    expect(rewrite("text-sm font-medium md:font-bold")).toBe("text-sm font-sans-medium md:font-sans-bold");
  });
  it("drops thin, light and normal weights", () => {
    expect(rewrite("font-normal text-sm")).toBe("text-sm");
    expect(rewrite("text-sm font-light")).toBe("text-sm");
  });
  it("takes a variant prefix with a dropped weight", () => {
    expect(rewrite("text-sm md:font-normal text-muted-foreground")).toBe("text-sm text-muted-foreground");
    expect(rewrite("md:font-normal text-sm")).toBe("text-sm");
    expect(rewrite("text-sm sm:hover:font-light")).toBe("text-sm");
  });
});
