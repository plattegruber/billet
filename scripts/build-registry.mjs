// Generates registry.json (shadcn-compatible) and llms.txt from the source, so neither can drift.
// Run: npm run registry
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const GROUPS = [
  { dir: "src/lib", type: "registry:lib", title: "Lib" },
  { dir: "src/components/ui", type: "registry:ui", title: "2D components" },
  { dir: "src/components/charts", type: "registry:ui", title: "Charts" },
  { dir: "src/components/iso", type: "registry:ui", title: "Isometric kit" },
];
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const npmDeps = Object.keys(pkg.dependencies);

const clean = (doc) => doc.replace(/^\/\*\*|\*\/$/g, "").split("\n").map((l) => l.replace(/^\s*\*? ?/, "")).join(" ").replace(/\s+/g, " ").trim();

function parse(path) {
  const src = readFileSync(path, "utf8");
  const name = basename(path).replace(/\.tsx?$/, "");
  const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
  // every exported function/const with the doc comment directly above it
  const exports = [...src.matchAll(/(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?export (?:function|const) (\w+)/g)].map((m) => ({ name: m[2], doc: m[1] ? clean(m[1].trim()) : "" }));
  const types = [...src.matchAll(/export (?:interface|type) (\w+)[^\n]*(?:\{\n[\s\S]*?\n\}|;)/g)].map((m) => m[0]);
  return {
    name,
    path,
    exports,
    types,
    description: exports.find((e) => e.doc)?.doc ?? "",
    dependencies: npmDeps.filter((d) => imports.some((i) => i === d || i.startsWith(`${d}/`))),
    registryDependencies: [...new Set(imports.filter((i) => i.startsWith("@/") || i.startsWith("./")).map((i) => basename(i)))].filter((n) => n !== name && n !== "index"),
  };
}

const groups = GROUPS.map((g) => ({ ...g, files: readdirSync(g.dir).filter((f) => /\.tsx?$/.test(f)).sort().map((f) => parse(join(g.dir, f))) }));

const registry = {
  $schema: "https://ui.shadcn.com/schema/registry.json",
  name: "billet",
  homepage: "https://github.com/plattegruber/billet",
  items: [
    {
      name: "billet-theme",
      type: "registry:style",
      title: "Billet theme",
      description: "Design tokens, textures and motion. Required by every component.",
      dependencies: ["tailwindcss"],
      files: [{ path: "src/styles/billet.css", type: "registry:file", target: "src/styles/billet.css" }],
    },
    ...groups.flatMap((g) =>
      g.files.map((f) => ({
        name: f.name,
        type: g.type,
        title: f.exports.map((e) => e.name).filter((n) => /^[A-Z]/.test(n)).join(", ") || f.name,
        description: f.description,
        dependencies: f.dependencies,
        registryDependencies: [...(g.type === "registry:ui" ? ["billet-theme"] : []), ...f.registryDependencies],
        files: [{ path: f.path, type: g.type }],
      })),
    ),
  ],
};
writeFileSync("registry.json", JSON.stringify(registry, null, 2) + "\n");

let llms = `# Billet

> A React + TypeScript + Tailwind v4 component library for software development factories (agent fleets, pipelines, work queues): 2D controls, textured charts, and a composable isometric scene kit. Source is copied into your repo; you own it.

Read AGENTS.md first: it holds the rules (tokens, status vocabulary, texture meanings, motion policy).
Import anything from \`@/index\`, or from its own file. Every component below lists its exports and its full props.

`;
for (const g of groups) {
  llms += `## ${g.title}\n\n`;
  for (const f of g.files) {
    llms += `### ${f.path}\n\n`;
    for (const e of f.exports) llms += `- \`${e.name}\`${e.doc ? ` — ${e.doc}` : ""}\n`;
    if (f.types.length) llms += `\n\`\`\`ts\n${f.types.join("\n\n")}\n\`\`\`\n`;
    llms += "\n";
  }
}
writeFileSync("llms.txt", llms);
console.log(`registry.json: ${registry.items.length} items · llms.txt: ${llms.split("\n").length} lines`);
