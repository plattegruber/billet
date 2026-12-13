import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs modules without types
import { importsOf, itemOf } from "../scripts/registry-lib.mjs";
// @ts-expect-error plain .mjs modules without types
import { checkLine, slowMotion } from "../scripts/rules-lib.mjs";

const names = (rel: string, line: string): string[] => checkLine(rel, line).map((v: { name: string }) => v.name);

describe("design rule checker", () => {
  it("limits a change to 700 ms however the duration is written", () => {
    expect(slowMotion('class: "transition-opacity duration-700"')).toEqual([]);
    expect(slowMotion('class: "transition-opacity duration-900"')).toEqual(["duration-900"]);
    expect(slowMotion('style: { transition: "opacity 700ms" }')).toEqual([]);
    expect(slowMotion('style: { transition: "opacity 900ms" }')).toEqual(["900ms"]);
    expect(slowMotion("--animate-draw: bl-draw 0.7s var(--ease-snap) both;")).toEqual([]);
    expect(slowMotion("--animate-draw: bl-draw 0.9s var(--ease-snap) both;")).toEqual(["0.9s"]);
  });
  it("does not limit continuous work indicators, or numbers that are not durations", () => {
    expect(slowMotion("--animate-lamp: bl-lamp 1.6s ease-out infinite;")).toEqual([]);
    expect(slowMotion('animation: "iso-flow 0.8s linear infinite"')).toEqual([]);
    expect(slowMotion("const columns = 900; // not ms")).toEqual([]);
    expect(slowMotion('value="4m 12s"')).toEqual([]);
  });
  it("reports slow motion in the core, the shells and the stylesheet", () => {
    const line = 'style: { transition: "opacity 900ms" }';
    expect(names("src/core/ui/x.ts", line)).toContain("slow-motion");
    expect(names("src/svelte/X.svelte", line)).toContain("slow-motion");
    expect(names("src/styles/billet.css", "--animate-x: bl-x 2s both;")).toContain("slow-motion");
  });
  it("catches raw colours, palette classes, built class names, glass and framework imports in the core", () => {
    expect(names("src/core/ui/x.ts", 'fill: "#ff0000"')).toContain("raw-colour");
    expect(names("src/styles/billet.css", "--bl-ink: #15171c;")).toEqual([]);
    expect(names("src/react/x.tsx", 'className="text-gray-500"')).toContain("palette-class");
    expect(names("src/core/ui/x.ts", "class: `bg-${tone}`")).toContain("built-class");
    expect(names("src/docs/app.tsx", 'className="backdrop-blur-sm"')).toContain("soft-shadow");
    expect(names("src/core/ui/x.ts", 'import { useState } from "react";')).toContain("core-framework");
    expect(names("src/react/x.tsx", 'import { cn } from "@/core";')).toContain("alias-import");
  });
  it("catches every font family utility the theme generates, and leaves the type roles alone", () => {
    for (const family of ["font-sans", "font-mono", "font-serif", "font-label"])
      expect(names("src/react/x.tsx", `className="${family} text-lg"`)).toEqual(["font-family"]);
    expect(names("src/docs/app.tsx", 'className="font-label text-lg font-bold uppercase"')).toEqual(["font-family"]);
    expect(names("src/core/ui/x.ts", 'class: "label num font-bold font-medium text-ink"')).toEqual([]);
    expect(names("src/styles/billet.css", "font-family: var(--font-label);")).toEqual([]);
  });
  it("leaves comments and explicitly ignored lines alone", () => {
    expect(names("src/core/ui/x.ts", "  // e.g. PR #381 fixed it")).toEqual([]);
    expect(names("src/core/ui/x.ts", 'class: "rounded-full" // rules-ignore: a lamp')).toEqual([]);
  });
});

describe("registry generator", () => {
  it("classifies Windows and POSIX paths the same way", () => {
    expect(itemOf("src\\react\\board.tsx")).toBe("react-board");
    expect(itemOf("src/react/board.tsx")).toBe("react-board");
    expect(itemOf("src\\svelte\\DataTable.svelte")).toBe("svelte-data-table");
    expect(itemOf("src\\core\\ui\\board.ts")).toBe("core-board");
    expect(itemOf("src/core/cn.ts")).toBe("core");
    expect(itemOf("src/svelte/tabs-context.ts")).toBe("svelte-tabs");
    expect(itemOf("src\\styles\\billet.css")).toBe("theme");
  });
  it("reads imports in any quote style, including side-effect and type imports", () => {
    const source = `import a from "./a";\nimport { b } from './b';\nimport type { C } from "../c";\nimport "./side";\nexport * from "./d";`;
    expect(importsOf("x.ts", source)).toEqual(["./a", "./b", "../c", "./side", "./d"]);
  });
  it("does not mistake prose or strings for imports", () => {
    const source = `// import x from "./not-real"\nconst help = 'write: import y from "./also-not"';\n/** from "./nor-this" */\nimport real from "./real";`;
    expect(importsOf("x.ts", source)).toEqual(["./real"]);
  });
  it("reads a Svelte file's imports from its script block only", () => {
    const source = `<script lang="ts">\n  import View from './View.svelte';\n  import { meter } from "../core/ui/meter";\n</script>\n\n<p>import nothing from "./markup"</p>`;
    expect(importsOf("Meter.svelte", source)).toEqual(["./View.svelte", "../core/ui/meter"]);
  });
});
