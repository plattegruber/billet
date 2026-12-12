// Generates registry.json (shadcn-compatible) and llms.txt from the source, so neither can drift.
// Run: npm run registry
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const walk = (dir) => readdirSync(dir).sort().flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const clean = (doc) => doc.replace(/^\/\*\*|\*\/$/g, "").split("\n").map((l) => l.replace(/^\s*\*? ?/, "")).join(" ").replace(/\s+/g, " ").trim();

function parse(path) {
  const src = readFileSync(path, "utf8");
  // every exported function/const with the doc comment directly above it
  const exports = [...src.matchAll(/(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?export (?:function|const) (\w+)/g)].map((m) => ({ name: m[2], doc: m[1] ? clean(m[1].trim()) : "" }));
  const types = [...src.matchAll(/export (?:interface|type) (\w+)[^\n]*(?:\{\n[\s\S]*?\n\}|;)/g)].map((m) => m[0]);
  return { path, exports, types };
}

const core = walk("src/core").filter((f) => f.endsWith(".ts") && !f.endsWith("index.ts"));
const react = walk("src/react");
const svelte = walk("src/svelte");
const item = (name, title, description, files, dependencies, registryDependencies = []) => ({
  name,
  type: "registry:lib",
  title,
  description,
  dependencies,
  registryDependencies,
  files: files.map((path) => ({ path, type: "registry:file", target: path })),
});

const registry = {
  $schema: "https://ui.shadcn.com/schema/registry.json",
  name: "billet",
  homepage: "https://github.com/plattegruber/billet",
  items: [
    item("billet-theme", "Billet theme", "Design tokens, textures and motion. Required by everything.", ["src/styles/billet.css"], ["tailwindcss"]),
    item("billet-core", "Billet core", "Framework-free drawing, logic, class recipes and types.", core.concat("src/core/index.ts"), ["clsx", "tailwind-merge"], ["billet-theme"]),
    item("billet-react", "Billet for React", "React 19 components: a thin shell over the core.", react, ["react", "react-aria-components"], ["billet-core"]),
    item("billet-svelte", "Billet for Svelte", "Svelte 5 components: a thin shell over the core.", svelte, ["svelte"], ["billet-core"]),
  ],
};
writeFileSync("registry.json", JSON.stringify(registry, null, 2) + "\n");

const svelteNames = svelte.filter((f) => f.endsWith(".svelte")).map((f) => f.split("/").pop().replace(".svelte", ""));
const reactNames = [...new Set(react.filter((f) => f.endsWith(".tsx")).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/export (?:function|const) ([A-Z]\w+)/g)].map((m) => m[1])))].sort();

let llms = `# Billet

> A UI library for software development factories (agent fleets, pipelines, work queues): 2D controls, textured charts and a composable isometric scene kit. A framework-free TypeScript core with thin React and Svelte shells. Source is copied into your repo; you own it.

Read AGENTS.md first: it holds the rules (tokens, status vocabulary, texture meanings, motion policy, how the layers fit).

## How to use it

- Components come from the shell: \`@/react\` or \`@/svelte\`. Both export the same names with the same props.
- Types, formatters, the status vocabulary and the \`iso*\` part functions come from \`@/core\`.
- Props are documented once, below, on the core types. Shells differ only where frameworks do:
  React uses \`className\`, \`children\` and \`onClick\`; Svelte uses \`class\`, snippets and \`onclick\`.
- Isometric scenes take data, not children: \`<IsoScene extent={[w, d, h]} label="…" parts={[isoFloor({…}), isoStation({…})]} />\`.

React components: ${reactNames.join(", ")}

Svelte components: ${svelteNames.join(", ")}

`;
for (const f of core.map(parse)) {
  llms += `## ${f.path}\n\n`;
  for (const e of f.exports) llms += `- \`${e.name}\`${e.doc ? ` — ${e.doc}` : ""}\n`;
  if (f.types.length) llms += `\n\`\`\`ts\n${f.types.join("\n\n")}\n\`\`\`\n`;
  llms += "\n";
}
writeFileSync("llms.txt", llms);
console.log(`registry.json: ${registry.items.length} items · llms.txt: ${llms.split("\n").length} lines`);
