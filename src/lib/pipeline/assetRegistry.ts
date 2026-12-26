import { getMediaUrl } from "@/lib/media";
import type { ExamData, LevelId } from "@/types/exam";
import type {
  AssetRecord,
  AssetRegistryManifest,
  PartAssetRole,
  ValidationFinding,
} from "./types";

const EXTENSION_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};

/** Normalizes any storage key so it never has leading slashes or backslashes. */
export function normalizeObjectKey(raw: string): string {
  return raw.trim().replace(/\\/g, "/").replace(/^\/+/, "");
}

/** Infers MIME type from a file path or object key. */
export function inferMimeType(key: string): string {
  const lower = key.toLowerCase();
  const dot = lower.lastIndexOf(".");
  if (dot < 0) return "application/octet-stream";
  return EXTENSION_MIME[lower.slice(dot)] ?? "application/octet-stream";
}

/**
 * Generates the canonical R2 object key for an exam asset.
 * Keeps asset paths deterministic so AI agents never guess URLs or keys.
 */
export function canonicalAssetKey(params: {
  level: LevelId;
  examId: string;
  partId?: string;
  fileName: string;
}): string {
  const segments = [params.level, params.examId];
  if (params.partId) segments.push(params.partId);
  segments.push(params.fileName.replace(/^\/+/, ""));
  return normalizeObjectKey(segments.join("/"));
}

/** Creates a deterministic AssetRecord with stable id and normalized key. */
export function createAssetRecord(params: {
  level: LevelId;
  examId: string;
  partId?: string;
  role: "audio" | PartAssetRole;
  objectKey: string;
  width?: number;
  height?: number;
  byteSize?: number;
  verified?: boolean;
}): AssetRecord {
  const key = normalizeObjectKey(params.objectKey);
  return {
    id: key,
    objectKey: key,
    examId: params.examId,
    level: params.level,
    partId: params.partId,
    role: params.role,
    mimeType: inferMimeType(key),
    width: params.width,
    height: params.height,
    byteSize: params.byteSize,
    verified: params.verified,
  };
}

/** Upserts an asset into a manifest idempotently (no duplicate records). */
export function upsertAssetInManifest(
  manifest: AssetRegistryManifest,
  record: AssetRecord,
): AssetRegistryManifest {
  const existingIndex = manifest.assets.findIndex((a) => a.id === record.id);
  if (existingIndex < 0) {
    return {
      ...manifest,
      assets: [...manifest.assets, record],
    };
  }
  const next = [...manifest.assets];
  next[existingIndex] = { ...next[existingIndex], ...record };
  return { ...manifest, assets: next };
}

/** Extracts an AssetRegistryManifest from an existing ExamData. */
export function extractAssetManifestFromExam(
  exam: ExamData,
): AssetRegistryManifest {
  let manifest: AssetRegistryManifest = {
    examId: exam.id,
    level: exam.level,
    generatedAt: new Date().toISOString(),
    assets: [],
  };

  if (exam.audioPath) {
    manifest = upsertAssetInManifest(
      manifest,
      createAssetRecord({
        level: exam.level,
        examId: exam.id,
        role: "audio",
        objectKey: exam.audioPath,
      }),
    );
  }

  for (const part of exam.parts) {
    if (part.audioPath) {
      manifest = upsertAssetInManifest(
        manifest,
        createAssetRecord({
          level: exam.level,
          examId: exam.id,
          partId: part.id,
          role: "audio",
          objectKey: part.audioPath,
        }),
      );
    }
    if (part.imagePath) {
      const role: PartAssetRole = part.imagePath.includes("word-bank")
        ? "word_bank"
        : "part_scene";
      manifest = upsertAssetInManifest(
        manifest,
        createAssetRecord({
          level: exam.level,
          examId: exam.id,
          partId: part.id,
          role,
          objectKey: part.imagePath,
          width: part.imageSize?.width,
          height: part.imageSize?.height,
        }),
      );
    }

    for (const q of part.questions) {
      if (q.imagePath) {
        manifest = upsertAssetInManifest(
          manifest,
          createAssetRecord({
            level: exam.level,
            examId: exam.id,
            partId: part.id,
            role: "question_image",
            objectKey: q.imagePath,
            width: q.imageSize?.width,
            height: q.imageSize?.height,
          }),
        );
      }
      if (q.type === "mcq") {
        for (const opt of q.options) {
          if (opt.imagePath) {
            manifest = upsertAssetInManifest(
              manifest,
              createAssetRecord({
                level: exam.level,
                examId: exam.id,
                partId: part.id,
                role: "option_images",
                objectKey: opt.imagePath,
              }),
            );
          }
        }
      }
    }
  }

  return manifest;
}

/** Resolves the public URL for a registered asset via the shared media layer. */
export function resolveRegisteredAssetUrl(record: AssetRecord): string {
  return getMediaUrl(record.objectKey) ?? `/${record.objectKey}`;
}

/** Looks up the first matching asset for a part and role. */
export function findPartAsset(
  manifest: AssetRegistryManifest | undefined,
  partId: string,
  role: PartAssetRole | "audio",
): AssetRecord | undefined {
  if (!manifest) return undefined;
  return manifest.assets.find((a) => a.partId === partId && a.role === role);
}

/** Looks up all assets matching a part and role, sorted deterministically. */
export function findPartAssets(
  manifest: AssetRegistryManifest | undefined,
  partId: string,
  role: PartAssetRole,
): AssetRecord[] {
  if (!manifest) return [];
  return manifest.assets
    .filter((a) => a.partId === partId && a.role === role)
    .sort((a, b) => a.objectKey.localeCompare(b.objectKey));
}

/**
 * Validates every asset in a manifest against a caller-supplied existence
 * predicate (e.g. filesystem check in Node or R2 HEAD check in server routes).
 */
export function verifyManifestAssets(
  manifest: AssetRegistryManifest,
  exists: (objectKey: string) => boolean,
): { manifest: AssetRegistryManifest; findings: ValidationFinding[] } {
  const findings: ValidationFinding[] = [];
  const updated: AssetRecord[] = manifest.assets.map((record) => {
    if (/^(?:https?:)?\/\//i.test(record.objectKey)) {
      return { ...record, verified: true };
    }
    const ok = exists(record.objectKey);
    if (!ok) {
      findings.push({
        code: "ASSET_MISSING",
        severity: "BLOCKER",
        path: record.partId ? `${record.partId}:${record.role}` : record.role,
        message: `Asset "${record.objectKey}" is missing or inaccessible.`,
      });
    }
    if (record.mimeType === "application/octet-stream") {
      findings.push({
        code: "ASSET_UNKNOWN_MIME",
        severity: "WARNING",
        path: record.objectKey,
        message: `Asset "${record.objectKey}" has an unrecognized file extension.`,
      });
    }
    return { ...record, verified: ok };
  });

  return {
    manifest: { ...manifest, assets: updated },
    findings,
  };
}
