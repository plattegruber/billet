// The rules in AGENTS.md that a machine can check, as pure functions so they can be tested. The CLI is check-rules.mjs.

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const UTIL = "bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret";

/** [name, which files, pattern, why] */
export const RULES = [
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
    /\bfont-(?:sans|mono|serif|label)\b|font-family/g,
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

/** Rule 5: nothing that moves once (a transition, a one-shot animation) may take longer than this. */
export const MAX_MOTION_MS = 700;
const DURATION = /\bduration-(\d+)\b|(?<![\w.-])(\d*\.?\d+)(ms|s)\b/g;
const TIMED = /transition|animation|--animate-|\bduration-|\bms\b/;

/**
 * Durations on a line that break rule 5. Continuous work indicators (`infinite`: a belt, a lamp) are a different
 * thing from "how long does a change take" and are not limited here. Delays are not durations, but a line is
 * too little context to tell them apart, so keep them under the limit too or mark the line `rules-ignore`.
 */
export function slowMotion(line) {
  if (!TIMED.test(line) || /\binfinite\b/.test(line)) return [];
  const found = [];
  for (const m of line.matchAll(DURATION)) {
    const ms = m[1] !== undefined ? Number(m[1]) : Number(m[2]) * (m[3] === "s" ? 1000 : 1);
    if (ms > MAX_MOTION_MS) found.push(m[0]);
  }
  return found;
}

/** Every violation on one line of one file. `rel` is the path from the repo root, with forward slashes. */
export function checkLine(rel, line) {
  if (line.includes("rules-ignore") || /^\s*(?:\*|\/\/|\/\*)/.test(line)) return []; // comments are prose
  const out = [];
  for (const [name, applies, pattern, why] of RULES) {
    if (!applies(rel)) continue;
    for (const m of line.matchAll(pattern)) out.push({ name, match: m[0], why });
  }
  if (/^src\/(core|react|svelte|styles)\//.test(rel))
    for (const match of slowMotion(line))
      out.push({ name: "slow-motion", match, why: `Rule 5: a change takes at most ${MAX_MOTION_MS} ms` });
  return out;
}
