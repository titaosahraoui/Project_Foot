import { existsSync, readdirSync, readFileSync } from "node:fs";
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

// Waits for Task 4, which adds the first generated components.
describe("generated components in src/components/ui", () => {
  it.skipIf(noUi)("uses Inter's family classes instead of weight classes", () => {
    for (const [file, source] of uiSources()) {
      expect(source, file).not.toMatch(/\bfont-(thin|light|normal|medium|semibold|bold|extrabold|black)\b/);
    }
  });
  it.skipIf(noUi)("sets Inter on the components that render text without a weight", () => {
    for (const file of ["text.tsx", "input.tsx", "textarea.tsx"]) {
      if (existsSync(join(uiDir, file))) {
        expect(uiSource(file), file).toMatch(/\bfont-sans\b(?!-)/);
      }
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
