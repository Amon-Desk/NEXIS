#!/usr/bin/env node
/**
 * Deterministically applies verified Asset Registry manifest(s) onto their
 * target exam JSON files under `data/exams/<level>/<examId>.json`.
 *
 * - Sets `part.imagePath`, `part.imageSize`, `part.layout = "split_media_left"`,
 *   and `part.zoomable = true` for every PDF-first reference page in the manifest.
 * - Preserves all existing answer keys, coordinates, audioPath, and metadata.
 * - Also updates `templateId` and `schemaVersion` if absent.
 *
 * Usage:
 *   node scripts/apply-asset-manifest.mjs --manifest-dir work/flyers/manifests
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function parseArgs(argv) {
  const manifests = [];
  let requireVerified = true;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--manifest" && argv[i + 1]) {
      manifests.push(path.resolve(ROOT, argv[++i]));
    } else if (argv[i] === "--manifest-dir" && argv[i + 1]) {
      const dir = path.resolve(ROOT, argv[++i]);
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith(".manifest.json"))
        .sort()
        .map((f) => path.join(dir, f));
      manifests.push(...files);
    } else if (argv[i] === "--allow-unverified") {
      requireVerified = false;
    }
  }
  return { manifests, requireVerified };
}

function main() {
  const { manifests, requireVerified } = parseArgs(process.argv.slice(2));
  if (manifests.length === 0) {
    console.error(
      "Usage: node scripts/apply-asset-manifest.mjs (--manifest <file> | --manifest-dir <dir>) [--allow-unverified]",
    );
    process.exit(1);
  }

  for (const manifestPath of manifests) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const { level, examId, assets } = manifest;
    const examPath = path.join(ROOT, "data", "exams", level, `${examId}.json`);
    if (!fs.existsSync(examPath)) {
      console.error(`[apply] Missing exam JSON: ${examPath}`);
      process.exit(1);
    }

    if (requireVerified) {
      const unverified = assets.filter((a) => !a.verified);
      if (unverified.length > 0) {
        console.error(
          `[apply] Refusing to update ${level}/${examId}: ${unverified.length} asset(s) not yet verified on R2.`,
        );
        process.exit(1);
      }
    }

    const exam = JSON.parse(fs.readFileSync(examPath, "utf8"));
    const assetByPart = new Map(assets.map((a) => [a.partId, a]));

    let updatedParts = 0;
    for (const part of exam.parts) {
      const asset = assetByPart.get(part.id);
      if (!asset) continue;

      part.layout = "split_media_left";
      part.imagePath = asset.objectKey;
      if (asset.width && asset.height) {
        part.imageSize = { width: asset.width, height: asset.height };
      }
      part.zoomable = true;

      // For PDF-first parts whose full reference page now sits on the left,
      // clear redundant legacy single-crop question/option images so the
      // answer sheet stays compact and doesn't duplicate the page.
      if (
        part.id === "l-p3" ||
        part.id === "l-p4" ||
        part.id === "rw-p5" ||
        part.id === "rw-p7"
      ) {
        for (const q of part.questions) {
          delete q.imagePath;
          delete q.imageCrop;
          delete q.imageSize;
          delete q.sceneGroupId;
          if (Array.isArray(q.options)) {
            for (const opt of q.options) {
              delete opt.imagePath;
            }
          }
        }
      }

      updatedParts++;
    }

    exam.schemaVersion = exam.schemaVersion ?? 2;
    exam.templateId = exam.templateId ?? `${level}-2018`;

    fs.writeFileSync(examPath, `${JSON.stringify(exam, null, 2)}\n`, "utf8");
    console.log(
      `[apply] Updated ${level}/${examId}.json (${updatedParts} part(s) linked to verified R2 pages)`,
    );
  }
}

main();
