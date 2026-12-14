import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";

// Two docs apps over one core: index.html (React) and svelte.html (Svelte), plus app.html, a small demo app, factory.html, a personal software factory, and setups.html, five ways to talk to its foreman.
// `--mode single` / `--mode single-svelte` / `--mode single-app` emit one self-contained HTML file each (handy for sharing).
export default defineConfig(({ mode }) => {
  const single = mode.startsWith("single");
  const page =
    mode === "single-svelte"
      ? "svelte.html"
      : mode === "single-app"
        ? "app.html"
        : mode === "single-factory"
          ? "factory.html"
          : "index.html";
  return {
    plugins: [react({ include: /\.tsx$/ }), svelte(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
    // under Vitest, resolve Svelte to its browser build so components can be mounted in jsdom
    resolve: { alias: { "@": "/src" }, conditions: process.env.VITEST ? ["browser"] : undefined },
    // git worktrees made by coding agents live under .claude/: their tests are theirs to run
    test: { exclude: [...configDefaults.exclude, ".claude/**"] },
    build: {
      outDir: single ? `dist-${mode}` : "dist",
      rollupOptions: {
        input: single ? page : ["index.html", "svelte.html", "app.html", "factory.html", "setups.html"],
      },
    },
  };
});
