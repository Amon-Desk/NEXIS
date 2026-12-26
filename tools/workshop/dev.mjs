import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const electronBin = path.join(
  ROOT,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "electron.cmd" : "electron",
);

const server = await createServer({
  configFile: path.join(ROOT, "vite.config.ts"),
});
await server.listen();
const address = server.resolvedUrls?.local?.[0] ?? "http://127.0.0.1:5178/";
console.log(`[workshop-dev] Vite renderer listening at ${address}`);

const child = spawn(electronBin, ["."], {
  cwd: ROOT,
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    WORKSHOP_DEV_URL: address,
  },
});

child.on("exit", async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
