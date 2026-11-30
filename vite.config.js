import { defineConfig } from "vite";
// The page is served from the repository's own path on the published site.
export default defineConfig({ base: "/walker-drop/", build: { outDir: "dist", chunkSizeWarningLimit: 1200 } });
