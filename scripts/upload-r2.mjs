#!/usr/bin/env node
/**
 * Reusable Cloudflare R2 Asset Uploader & Verifier (via local `npx wrangler`).
 *
 * Uploads all assets declared in one or more Asset Registry manifest JSON files
 * to an R2 bucket, then optionally verifies every uploaded object via HTTP HEAD
 * against the public R2 base URL and updates `verified: true` in the manifest.
 *
 * Usage:
 *   node scripts/upload-r2.mjs --bucket nexis-media --manifest work/flyers/manifests/fl1-01.manifest.json
 *   node scripts/upload-r2.mjs --bucket nexis-media --manifest-dir work/flyers/manifests --verify
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DEFAULT_BUCKET = "nexis-media";

function parseArgs(argv) {
  const args = {
    bucket: DEFAULT_BUCKET,
    manifests: [],
    verify: false,
    dryRun: false,
    onlyUnverified: false,
    baseUrl: "",
  };

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--bucket" && argv[i + 1]) {
      args.bucket = argv[++i];
    } else if (flag === "--manifest" && argv[i + 1]) {
      args.manifests.push(path.resolve(ROOT, argv[++i]));
    } else if (flag === "--manifest-dir" && argv[i + 1]) {
      const dir = path.resolve(ROOT, argv[++i]);
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith(".manifest.json"))
        .sort()
        .map((f) => path.join(dir, f));
      args.manifests.push(...files);
    } else if (flag === "--verify") {
      args.verify = true;
    } else if (flag === "--base-url" && argv[i + 1]) {
      args.baseUrl = argv[++i].replace(/\/+$/, "");
    } else if (flag === "--dry-run") {
      args.dryRun = true;
    } else if (flag === "--only-unverified") {
      args.onlyUnverified = true;
    }
  }
  return args;
}

function readEnvMediaBaseUrl() {
  if (process.env.NEXT_PUBLIC_MEDIA_BASE_URL) {
    return process.env.NEXT_PUBLIC_MEDIA_BASE_URL.trim().replace(/\/+$/, "");
  }
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return "";
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*NEXT_PUBLIC_MEDIA_BASE_URL\s*=\s*(.+)\s*$/);
    if (match) {
      return match[1].trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
    }
  }
  return "";
}

function uploadObject(bucket, objectKey, localFile, contentType) {
  const isWin = process.platform === "win32";
  const bin = isWin ? "npx.cmd" : "npx";
  const cmdArgs = [
    "wrangler",
    "r2",
    "object",
    "put",
    `${bucket}/${objectKey}`,
    "--file",
    localFile,
    "--content-type",
    contentType || "application/octet-stream",
    "--remote",
  ];
  execFileSync(bin, cmdArgs, {
    cwd: ROOT,
    stdio: "pipe",
    shell: isWin,
  });
}

async function verifyObject(baseUrl, objectKey) {
  const url = `${baseUrl}/${objectKey.replace(/^\/+/, "")}`;
  const res = await fetch(url, { method: "HEAD" });
  return { ok: res.ok, status: res.status, url };
}

async function processManifest(manifestPath, opts) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  console.log(
    `\n[r2-upload] Manifest: ${path.relative(ROOT, manifestPath)} (${assets.length} asset(s))`,
  );

  let uploaded = 0;
  let failed = 0;

  for (const asset of assets) {
    if (opts.onlyUnverified && asset.verified) {
      continue;
    }
    const objectKey = String(asset.objectKey || "").replace(/^\/+/, "");
    const localRel = asset.localPath || `public/${objectKey}`;
    const localFile = path.resolve(ROOT, localRel);

    if (!fs.existsSync(localFile)) {
      console.error(`  [ERROR] Missing local file: ${localRel}`);
      failed++;
      continue;
    }

    if (opts.dryRun) {
      console.log(`  [DRY-RUN] ${localRel} -> ${opts.bucket}/${objectKey}`);
      uploaded++;
      continue;
    }

    try {
      uploadObject(opts.bucket, objectKey, localFile, asset.mimeType);
      uploaded++;
      console.log(`  [OK] Uploaded ${objectKey}`);
    } catch (err) {
      failed++;
      console.error(
        `  [FAIL] ${objectKey}: ${err?.stderr?.toString()?.trim() || err.message}`,
      );
    }
  }

  let verifiedCount = 0;
  let verifyFailed = 0;

  if (opts.verify && !opts.dryRun) {
    if (!opts.baseUrl) {
      console.error("  [WARN] Skipping HTTP verify: NEXT_PUBLIC_MEDIA_BASE_URL not set.");
    } else {
      for (const asset of assets) {
        const objectKey = String(asset.objectKey || "").replace(/^\/+/, "");
        const check = await verifyObject(opts.baseUrl, objectKey);
        if (check.ok) {
          asset.verified = true;
          verifiedCount++;
        } else {
          asset.verified = false;
          verifyFailed++;
          console.error(`  [VERIFY FAIL] HTTP ${check.status} ${check.url}`);
        }
      }
      fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
      console.log(
        `  [VERIFY] ${verifiedCount}/${assets.length} verified HTTP 200 at ${opts.baseUrl}`,
      );
    }
  }

  return { uploaded, failed, verifiedCount, verifyFailed };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.manifests.length === 0) {
    console.error(
      "Usage: node scripts/upload-r2.mjs --bucket <name> (--manifest <file> | --manifest-dir <dir>) [--verify] [--dry-run]",
    );
    process.exit(1);
  }
  args.baseUrl = args.baseUrl || readEnvMediaBaseUrl();

  let totalUploaded = 0;
  let totalFailed = 0;
  let totalVerified = 0;
  let totalVerifyFailed = 0;

  for (const manifestPath of args.manifests) {
    const res = await processManifest(manifestPath, args);
    totalUploaded += res.uploaded;
    totalFailed += res.failed;
    totalVerified += res.verifiedCount;
    totalVerifyFailed += res.verifyFailed;
  }

  console.log(
    `\n[r2-upload] Summary: uploaded=${totalUploaded}, uploadFailed=${totalFailed}, verified=${totalVerified}, verifyFailed=${totalVerifyFailed}`,
  );
  if (totalFailed > 0 || totalVerifyFailed > 0) {
    process.exit(1);
  }
}

main();
