import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Two docs apps over one core: index.html (React) and svelte.html (Svelte).
// `--mode single` / `--mode single-svelte` emit one self-contained HTML file each (handy for sharing).
export default defineConfig(({ mode }) => {
  const single = mode.startsWith("single");
  const page = mode === "single-svelte" ? "svelte.html" : "index.html";
  return {
    plugins: [react({ include: /\.tsx$/ }), svelte(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
    resolve: { alias: { "@": "/src" } },
    build: {
      outDir: single ? `dist-${mode}` : "dist",
      rollupOptions: { input: single ? page : ["index.html", "svelte.html"] },
    },
  };
});
