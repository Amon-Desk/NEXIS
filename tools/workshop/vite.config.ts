import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const ROOT = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: ROOT,
  base: "./",
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5178,
    strictPort: true,
  },
  build: {
    outDir: path.join(ROOT, "dist", "renderer"),
    emptyOutDir: true,
    sourcemap: false,
  },
});
