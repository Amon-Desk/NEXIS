import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_MAIN = path.join(ROOT, "dist", "main");

fs.mkdirSync(OUT_MAIN, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(ROOT, "src", "main", "main.ts")],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  tsconfig: path.join(ROOT, "tsconfig.json"),
  outfile: path.join(OUT_MAIN, "main.cjs"),
  external: ["electron"],
  sourcemap: false,
});

await esbuild.build({
  entryPoints: [path.join(ROOT, "src", "main", "preload.ts")],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  outfile: path.join(OUT_MAIN, "preload.cjs"),
  external: ["electron"],
  sourcemap: false,
});

console.log("[build-main] Built dist/main/main.cjs and dist/main/preload.cjs");
