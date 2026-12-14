// Run after every `ui:add`: pnpm --filter @footconnect/mobile ui:fonts
//
// Android needs one font family per weight, and RNR's components use weight classes
// (`font-medium`) and set no family. This rewrites src/components/ui/*.tsx in place so that
// each weight class becomes Inter's family class, and Inter is set on the text that would
// otherwise fall back to the system font. It is the only change made to generated files.
// Running it twice changes nothing. See docs/adr/0005.
//
// Usage: node scripts/ui-fonts.mjs [directory]   (the directory defaults to src/components/ui)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const uiDir = process.argv[2] ?? join(root, "src/components/ui");

const WEIGHTS = [
  ["medium", "font-sans-medium"],
  ["semibold", "font-sans-semibold"],
  ["bold", "font-sans-bold"],
  ["extrabold", "font-sans-bold"],
  ["black", "font-sans-bold"],
];
const DROPPED = ["thin", "light", "normal"];

// Text that needs `font-sans` in the first class string after the anchor. The base text
// components set it themselves. The others render @rn-primitives' own `Text`, so the
// `font-sans` on text.tsx never reaches them.
const FONT_SANS_ANCHORS = {
  "text.tsx": ["const textVariants = cva("],
  "input.tsx": ["function Input("],
  "textarea.tsx": ["function Textarea("],
  "select.tsx": [
    "function SelectValue(",
    "function SelectLabel(",
    "<SelectPrimitive.ItemText",
  ],
  "dialog.tsx": ["function DialogDescription("],
  "alert-dialog.tsx": ["function AlertDialogDescription("],
};

const NOT_CLASS_CHAR = "(?![\\w-])";
const NOT_CLASS_START = "(?<![\\w-])";

function rewriteWeights(source) {
  let out = source;
  for (const [weight, family] of WEIGHTS) {
    out = out.replace(
      new RegExp(`${NOT_CLASS_START}font-${weight}${NOT_CLASS_CHAR}`, "g"),
      family,
    );
  }
  const dropped = DROPPED.join("|");
  // A dropped weight takes its variant prefixes with it ("md:font-normal"), so none is left behind.
  const prefixes = "(?:[\\w\\[\\]-]+:)*";
  out = out.replace(
    new RegExp(
      `\\s+${NOT_CLASS_START}${prefixes}font-(?:${dropped})${NOT_CLASS_CHAR}`,
      "g",
    ),
    "",
  );
  out = out.replace(
    new RegExp(
      `(?<![\\w:-])${prefixes}font-(?:${dropped})${NOT_CLASS_CHAR}\\s*`,
      "g",
    ),
    "",
  );
  return out;
}

function addFontSans(source, anchor) {
  const at = source.indexOf(anchor);
  if (at === -1) return source;
  const open = source.slice(at).search(/['"]/);
  if (open === -1) return source;
  const start = at + open;
  const quote = source[start];
  const end = source.indexOf(quote, start + 1);
  if (end === -1) return source;
  const classes = source.slice(start + 1, end);
  if (new RegExp(`${NOT_CLASS_START}font-sans${NOT_CLASS_CHAR}`).test(classes))
    return source;
  return `${source.slice(0, start + 1)}font-sans ${source.slice(start + 1)}`;
}

if (!existsSync(uiDir)) {
  console.log(`ui:fonts: ${uiDir} doesn't exist, nothing to do.`);
  process.exit(0);
}

let changed = 0;
for (const file of readdirSync(uiDir)
  .filter((name) => name.endsWith(".tsx"))
  .sort()) {
  const path = join(uiDir, file);
  const before = readFileSync(path, "utf8");
  let after = rewriteWeights(before);
  for (const anchor of FONT_SANS_ANCHORS[file] ?? []) {
    after = addFontSans(after, anchor);
  }
  if (after !== before) {
    writeFileSync(path, after);
    console.log(`ui:fonts: changed ${file}`);
    changed += 1;
  }
}
console.log(
  changed === 0
    ? "ui:fonts: nothing to change."
    : `ui:fonts: ${changed} file(s) changed.`,
);
