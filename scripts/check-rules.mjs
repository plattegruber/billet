// Enforces the rules in AGENTS.md that a machine can check. Run with `npm run rules`.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const files = walk(join(root, "src")).filter((f) => /\.(ts|tsx|svelte|css)$/.test(f));

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const UTIL = "bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret";

/** [name, which files, pattern, why] */
const RULES = [
  [
    "raw-colour",
    (f) => !f.endsWith("billet.css"),
    /#[0-9a-fA-F]{3,8}\b(?![\w-])|\b(?:rgb|hsl|oklch|oklab)a?\(/g,
    "Rule 1: colours live in billet.css; use a token",
  ],
  [
    "palette-class",
    () => true,
    new RegExp(`\\b(?:${UTIL})-(?:${PALETTE})-\\d{2,3}\\b|\\b(?:${UTIL})-(?:white|black)\\b`, "g"),
    "Rule 1: use the semantic utilities, not the Tailwind palette",
  ],
  [
    "built-class",
    (f) => !f.endsWith(".css"),
    new RegExp(`\\b(?:${UTIL})-\\$\\{`, "g"),
    "Rule 9: class names are literal; use the lookup tables in status.ts",
  ],
  [
    "soft-shadow",
    () => true,
    /\bshadow-(?:sm|md|lg|xl|2xl)\b|\bblur-(?:sm|md|lg|xl)\b|\bbackdrop-blur|\bbg-gradient-|\bbg-linear-|\brounded-full\b/g,
    "Rule 7: drawn, not floated",
  ],
  [
    "font-family",
    (f) => !f.endsWith(".css"),
    /\bfont-(?:sans|mono|serif)\b|font-family/g,
    "Rule 8: use the `label` and `num` roles",
  ],
  [
    "status-flag",
    (f) => f.includes("/core/") || f.includes("/react/") || f.includes("/svelte/"),
    /\bis(?:Failed|Running|Blocked|Done|Queued|Success|Error|Pending)\b|\bstatus\w*\s*(?:[=!]==?|:)\s*["'](?:success|error|pending)["']/g,
    "Rule 2: one status vocabulary",
  ],
  [
    "core-framework",
    (f) => f.includes("/core/"),
    /from\s+["'](?:react|react-dom|svelte|react-aria-components)(?:\/[^"']*)?["']/g,
    "The core never imports a framework",
  ],
  [
    "alias-import",
    (f) => /\/(core|react|svelte)\//.test(f),
    /from\s+["']@\//g,
    "Library files import by relative path to a specific file",
  ],
  [
    "barrel-import",
    (f) => /\/(core|react|svelte)\//.test(f) && !/index\.ts$/.test(f),
    /from\s+["']\.{1,2}(?:\/core)?(?:\/index)?["']/g,
    "Library files import a specific file, never a barrel",
  ],
  [
    "shell-geometry",
    (f) => /\/(react|svelte)\//.test(f),
    /\bMath\.(?:sin|cos|atan2|hypot)\b/g,
    "Shells never contain drawing or geometry",
  ],
];

// Rule 5: feedback 100–200 ms, data up to 700 ms. Looks at duration-* classes and literal `NNNms` in the core and shells.
const MOTION = /\bduration-(\d+)\b|\b(\d{3,5})ms\b/g;

let failures = 0;
for (const file of files) {
  const rel = relative(root, file);
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (line.includes("rules-ignore") || /^\s*(?:\*|\/\/|\/\*)/.test(line)) return; // comments are prose
    for (const [name, applies, pattern, why] of RULES) {
      if (!applies(rel)) continue;
      for (const m of line.matchAll(pattern)) {
        failures++;
        console.log(`${rel}:${i + 1}  ${name}  “${m[0]}”  ${why}`);
      }
    }
    if (/\/(core|react|svelte)\//.test(rel)) {
      for (const m of line.matchAll(MOTION)) {
        const ms = Number(m[1] ?? m[2]);
        if (m[1] && ms > 700) {
          failures++;
          console.log(`${rel}:${i + 1}  slow-motion  “${m[0]}”  Rule 5: nothing transitions for longer than 700 ms`);
        }
      }
    }
  });
}
if (failures) {
  console.log(
    `\n${failures} rule violation${failures === 1 ? "" : "s"}. Add “rules-ignore” on a line only with a reason next to it.`,
  );
  process.exit(1);
}
console.log(`rules: ${files.length} files clean`);
