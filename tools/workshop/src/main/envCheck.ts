import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { EnvReadinessReport, ReadinessCheckItem } from "../shared/types.ts";

const execFileAsync = promisify(execFile);

const EXPECTED_SCRIPTS = [
  "scripts/import-exams.ts",
  "scripts/validate-exams.mjs",
  "scripts/build-catalog.mjs",
  "scripts/upload-r2.mjs",
  "scripts/pdf_prep.py",
  "scripts/audit-question-bank.ts",
  "scripts/sync-question-bank.ts",
];

const EXPECTED_NPM_SCRIPTS = [
  "import:exams",
  "validate:exams",
  "build:catalog",
  "audit:question-bank",
  "sync:question-bank",
];

const AUTHORING_KIT_FILES = [
  "AUTHORING_SPEC.md",
  "GENERATION_PROMPT.md",
  "exam.schema.json",
  "metadata.schema.json",
  "taxonomy.json",
];

function parseEnvFileKeys(repoPath: string): Map<string, string> {
  const result = new Map<string, string>();
  const envPath = path.join(repoPath, ".env.local");
  if (!fs.existsSync(envPath)) return result;

  try {
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const idx = line.indexOf("=");
      if (idx <= 0) continue;
      const key = line.slice(0, idx).trim();
      const val = line
        .slice(idx + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
      result.set(key, val);
    }
  } catch {
    // Ignore unreadable .env.local
  }
  return result;
}

/**
 * Collects sensitive values from .env.local strictly inside the main process
 * so output logs can scrub them if any child script echoes them.
 * Never exposed over IPC.
 */
export function collectEnvSecretNeedles(repoPath: string): string[] {
  if (!repoPath) return [];
  const envMap = parseEnvFileKeys(repoPath);
  const sensitiveKeys = [
    "SUPABASE_SERVICE_ROLE_KEY",
    "STUDIO_SESSION_SECRET",
    "TEACHER_INVITE_CODE",
    "NEXT_PUBLIC_SHEETS_WEBHOOK_URL",
    "CLOUDFLARE_API_TOKEN",
  ];
  const needles: string[] = [];
  for (const key of sensitiveKeys) {
    const val = envMap.get(key);
    if (val && val.length >= 6) {
      needles.push(val);
    }
  }
  return needles;
}

async function runQuickProbe(
  command: string,
  args: string[],
  cwd?: string,
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd,
      timeout: 8000,
      windowsHide: true,
    });
    return {
      ok: true,
      stdout: String(stdout ?? "").trim(),
      stderr: String(stderr ?? "").trim(),
    };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    return {
      ok: false,
      stdout: String(e.stdout ?? "").trim(),
      stderr: String(e.stderr ?? e.message ?? "").trim(),
    };
  }
}

async function detectSystemNode(): Promise<{
  executable: string | null;
  version: string | null;
}> {
  const candidates: string[] = [];
  if (process.platform === "win32") {
    const whereRes = await runQuickProbe("where.exe", ["node"]);
    if (whereRes.ok && whereRes.stdout) {
      for (const line of whereRes.stdout.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed && fs.existsSync(trimmed)) candidates.push(trimmed);
      }
    }
    candidates.push(
      "C:\\Program Files\\nodejs\\node.exe",
      "C:\\Program Files (x86)\\nodejs\\node.exe",
    );
  } else {
    candidates.push("node");
  }

  for (const candidate of candidates) {
    const res = await runQuickProbe(candidate, ["-v"]);
    if (res.ok && res.stdout.startsWith("v")) {
      return { executable: candidate, version: res.stdout };
    }
  }

  // Fallback only if running inside non-packaged Node (e.g. unit tests)
  if (!process.versions.electron) {
    return { executable: process.execPath, version: process.version };
  }
  return { executable: null, version: null };
}

async function detectPython(): Promise<{
  executable: string | null;
  argsPrefix: string[];
  version: string | null;
  pdfDepsOk: boolean;
}> {
  const candidates: Array<{ bin: string; prefix: string[] }> =
    process.platform === "win32"
      ? [
          { bin: "py", prefix: ["-3"] },
          { bin: "python", prefix: [] },
          { bin: "python3", prefix: [] },
        ]
      : [
          { bin: "python3", prefix: [] },
          { bin: "python", prefix: [] },
        ];

  for (const cand of candidates) {
    const ver = await runQuickProbe(cand.bin, [...cand.prefix, "--version"]);
    if (ver.ok && /python\s+\d/i.test(ver.stdout || ver.stderr)) {
      const versionStr = (ver.stdout || ver.stderr).split(/\r?\n/)[0].trim();
      const deps = await runQuickProbe(cand.bin, [
        ...cand.prefix,
        "-c",
        "import fitz, PIL; print('OK')",
      ]);
      return {
        executable: cand.bin,
        argsPrefix: cand.prefix,
        version: versionStr,
        pdfDepsOk: deps.ok && deps.stdout.includes("OK"),
      };
    }
  }

  return { executable: null, argsPrefix: [], version: null, pdfDepsOk: false };
}

async function detectWrangler(repoPath: string): Promise<{
  available: boolean;
  detail: string;
  resolvedPath?: string;
}> {
  if (repoPath) {
    const localWranglerJs = path.join(
      repoPath,
      "node_modules",
      "wrangler",
      "bin",
      "wrangler.js",
    );
    const localWranglerPkg = path.join(
      repoPath,
      "node_modules",
      "wrangler",
      "package.json",
    );
    if (fs.existsSync(localWranglerJs) && fs.existsSync(localWranglerPkg)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(localWranglerPkg, "utf8")) as {
          version?: string;
        };
        return {
          available: true,
          detail: `Repo devDependency v${pkg.version ?? "installed"}`,
          resolvedPath: localWranglerJs,
        };
      } catch {
        return {
          available: true,
          detail: "Repo devDependency installed",
          resolvedPath: localWranglerJs,
        };
      }
    }
  }

  const globalProbe = await runQuickProbe(
    process.platform === "win32" ? "where.exe" : "which",
    ["wrangler"],
  );
  if (globalProbe.ok && globalProbe.stdout) {
    return {
      available: true,
      detail: "Global CLI detected",
      resolvedPath: globalProbe.stdout.split(/\r?\n/)[0].trim(),
    };
  }

  return {
    available: false,
    detail: "Not found (install wrangler in repo or globally for R2 upload)",
  };
}

export function verifyNexisRepository(repoPath: string): {
  valid: boolean;
  detail: string;
  missingItems: string[];
} {
  if (!repoPath || !fs.existsSync(repoPath)) {
    return {
      valid: false,
      detail: "No NEXIS repository directory selected",
      missingItems: ["repository directory"],
    };
  }

  const missing: string[] = [];
  const pkgPath = path.join(repoPath, "package.json");
  if (!fs.existsSync(pkgPath)) {
    return {
      valid: false,
      detail: "Selected folder is missing package.json",
      missingItems: ["package.json"],
    };
  }

  let pkgScripts: Record<string, string> = {};
  let pkgName = "";
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
      name?: string;
      scripts?: Record<string, string>;
    };
    pkgName = pkg.name ?? "";
    pkgScripts = pkg.scripts ?? {};
  } catch {
    return {
      valid: false,
      detail: "package.json could not be parsed",
      missingItems: ["valid package.json"],
    };
  }

  for (const scriptKey of EXPECTED_NPM_SCRIPTS) {
    if (!pkgScripts[scriptKey]) {
      missing.push(`npm script "${scriptKey}"`);
    }
  }
  for (const rel of EXPECTED_SCRIPTS) {
    if (!fs.existsSync(path.join(repoPath, rel))) {
      missing.push(rel);
    }
  }
  if (!fs.existsSync(path.join(repoPath, "data", "exams"))) {
    missing.push("data/exams/");
  }

  if (missing.length > 0) {
    return {
      valid: false,
      detail: `Incomplete NEXIS repo (${missing.length} missing: ${missing.slice(0, 3).join(", ")})`,
      missingItems: missing,
    };
  }

  return {
    valid: true,
    detail: `Connected (${pkgName || "esl-exam-web"} · ${EXPECTED_SCRIPTS.length} pipeline scripts verified)`,
    missingItems: [],
  };
}

export async function runEnvironmentReadinessCheck(
  repoPath: string,
): Promise<EnvReadinessReport> {
  const checks: ReadinessCheckItem[] = [];

  // 1. NEXIS Repository
  const repoCheck = verifyNexisRepository(repoPath);
  checks.push({
    id: "repo",
    label: "NEXIS Repository",
    status: repoCheck.valid ? "ok" : "error",
    detail: repoCheck.detail,
    resolvedPath: repoPath || undefined,
  });

  // 2. Node.js
  const nodeInfo = await detectSystemNode();
  checks.push({
    id: "node",
    label: "Node.js Runtime",
    status: nodeInfo.executable ? "ok" : "error",
    detail: nodeInfo.executable
      ? `${nodeInfo.version} available`
      : "Node.js not found on PATH (required to execute NEXIS pipeline scripts)",
    resolvedPath: nodeInfo.executable ?? undefined,
  });

  // 3. Python
  const pyInfo = await detectPython();
  checks.push({
    id: "python",
    label: "Python & PDF Tools",
    status: !pyInfo.executable ? "warn" : pyInfo.pdfDepsOk ? "ok" : "warn",
    detail: !pyInfo.executable
      ? "Python not detected (required for Certificate PDF preparation)"
      : pyInfo.pdfDepsOk
        ? `${pyInfo.version} · PyMuPDF & Pillow ready`
        : `${pyInfo.version} detected · install scripts/requirements-pdf.txt for PDF prep`,
    resolvedPath: pyInfo.executable ?? undefined,
  });

  // 4. Wrangler
  const wranglerInfo = await detectWrangler(repoPath);
  checks.push({
    id: "wrangler",
    label: "Wrangler CLI",
    status: wranglerInfo.available ? "ok" : "warn",
    detail: wranglerInfo.detail,
    resolvedPath: wranglerInfo.resolvedPath,
  });

  // 5. Authoring Kit
  const kitDir = repoPath
    ? path.join(repoPath, "docs", "nexis-authoring-kit")
    : "";
  const missingKit = kitDir
    ? AUTHORING_KIT_FILES.filter((f) => !fs.existsSync(path.join(kitDir, f)))
    : AUTHORING_KIT_FILES;
  checks.push({
    id: "authoring_kit",
    label: "NEXIS Authoring Kit",
    status: repoPath && missingKit.length === 0 ? "ok" : "error",
    detail:
      repoPath && missingKit.length === 0
        ? `Ready (${AUTHORING_KIT_FILES.length} spec, schema & taxonomy files)`
        : `Missing files: ${missingKit.join(", ")}`,
    resolvedPath: kitDir || undefined,
  });

  // 6. R2 Configuration (status only, no credentials exposed)
  const envMap = repoPath ? parseEnvFileKeys(repoPath) : new Map<string, string>();
  const hasMediaBaseUrl = Boolean(envMap.get("NEXT_PUBLIC_MEDIA_BASE_URL"));
  checks.push({
    id: "r2",
    label: "R2 Media Configuration",
    status: hasMediaBaseUrl ? "ok" : "warn",
    detail: hasMediaBaseUrl
      ? "Configured in .env.local (public media base URL set)"
      : "Not configured in .env.local (local public/ fallback; required for R2 HTTP verification)",
  });

  // 7. Supabase Configuration (status only, never expose keys or URLs)
  const hasSupaUrl = Boolean(envMap.get("NEXT_PUBLIC_SUPABASE_URL"));
  const hasSupaKey = Boolean(envMap.get("SUPABASE_SERVICE_ROLE_KEY"));
  checks.push({
    id: "supabase",
    label: "Supabase Configuration",
    status: hasSupaUrl && hasSupaKey ? "ok" : "warn",
    detail:
      hasSupaUrl && hasSupaKey
        ? "Configured in .env.local (ready for Question Bank sync)"
        : hasSupaUrl || hasSupaKey
          ? "Partially configured in .env.local (missing URL or service key)"
          : "Not configured in .env.local (required for Question Bank sync)",
  });

  return {
    checkedAt: new Date().toISOString(),
    repoValid: repoCheck.valid,
    nodeExecutable: nodeInfo.executable,
    pythonExecutable: pyInfo.executable,
    pythonArgsPrefix: pyInfo.argsPrefix,
    wranglerAvailable: wranglerInfo.available,
    checks,
  };
}
