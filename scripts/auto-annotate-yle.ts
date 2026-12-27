/**
 * NEXIS YLE AI Vision Auto-Annotator (Cách 1)
 *
 * Detects spatial coordinates for YLE Listening Part 1 (`image_pin_matching`)
 * and Listening Part 4/5 (`image_color_drop`) directly from each part's scanned
 * `scene.jpg` and existing target/zone `note` descriptions using Gemini Vision.
 *
 * - Never invents answers or labels; strictly updates coordinates on existing
 *   targets/zones and validates them with `validatePinQuestion` / `validateColorQuestion`.
 * - Defaults to `--dry-run` (lists placeholder parts needing calibration).
 * - Pass `--apply` with `GEMINI_API_KEY` set in `.env.local` or env to run
 *   Gemini Vision detection and write calibrated coordinates to the exam JSONs.
 *
 * Usage:
 *   npm run annotate:yle                              # dry-run scan
 *   npm run annotate:yle -- --exam movers/mv1-01 --apply
 *   npm run annotate:yle -- --apply                   # calibrate all placeholder YLE parts
 */

import fs from "node:fs";
import path from "node:path";
import { validateColorQuestion } from "@/lib/examValidateColor";
import { validatePinQuestion } from "@/lib/examValidatePin";
import type { YleLevelId } from "@/lib/yle";
import type {
  ExamData,
  ImageColorDropQuestion,
  ImagePinMatchingQuestion,
} from "@/types/exam";

const EXAMS_ROOT = path.join(process.cwd(), "data", "exams");
const PUBLIC_ROOT = path.join(process.cwd(), "public");
const YLE_LEVELS: readonly YleLevelId[] = ["starters", "movers", "flyers"];
const DEFAULT_MODEL = "gemini-2.5-flash";

interface DetectedBox {
  id: string;
  /** [ymin, xmin, ymax, xmax] normalized 0..1000 (Gemini native box_2d format). */
  box_2d: [number, number, number, number];
}

function hasPlaceholderPins(q: ImagePinMatchingQuestion): boolean {
  if (q.targets.length < 3) return false;
  const y0 = q.targets[0]?.y;
  return q.targets.every((t) => Math.abs(t.y - y0) < 0.01);
}

function hasPlaceholderZones(q: ImageColorDropQuestion): boolean {
  if (q.zones.length < 3) return false;
  const y0 = q.zones[0]?.y;
  const h0 = q.zones[0]?.h;
  return q.zones.every(
    (z) => Math.abs(z.y - y0) < 0.01 && Math.abs(z.h - h0) < 0.01,
  );
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Converts Gemini `box_2d` [ymin, xmin, ymax, xmax] (0..1000) to center pin %. */
export function box2dToPinPercent(box: [number, number, number, number]): {
  x: number;
  y: number;
} {
  const [ymin, xmin, ymax, xmax] = box;
  const x = clamp(round1(((xmin + xmax) / 2) / 10), 2, 98);
  const y = clamp(round1(((ymin + ymax) / 2) / 10), 2, 98);
  return { x, y };
}

/** Converts Gemini `box_2d` [ymin, xmin, ymax, xmax] (0..1000) to region % box. */
export function box2dToZonePercent(box: [number, number, number, number]): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const [ymin, xmin, ymax, xmax] = box;
  const rawX = clamp(round1(xmin / 10), 0, 96);
  const rawY = clamp(round1(ymin / 10), 0, 96);
  const rawW = clamp(round1((xmax - xmin) / 10), 4, 100 - rawX);
  const rawH = clamp(round1((ymax - ymin) / 10), 4, 100 - rawY);
  return { x: rawX, y: rawY, w: rawW, h: rawH };
}

async function detectBoxesWithGemini(params: {
  apiKey: string;
  model: string;
  imageAbsPath: string;
  taskKind: "people_pins" | "object_zones";
  items: { id: string; description: string }[];
}): Promise<DetectedBox[]> {
  const { apiKey, model, imageAbsPath, taskKind, items } = params;
  const imageBytes = fs.readFileSync(imageAbsPath);
  const ext = path.extname(imageAbsPath).toLowerCase();
  const mimeType = ext === ".png" ? "image/png" : "image/jpeg";

  const itemList = items
    .map((it) => `- ${it.id}: ${it.description}`)
    .join("\n");

  const prompt =
    taskKind === "people_pins"
      ? `You are locating specific people in a Cambridge Young Learners English (YLE) Listening Part 1 illustration.
Return the tight bounding box [ymin, xmin, ymax, xmax] (normalized 0 to 1000) for EACH person listed below.
Match every id exactly once.

People to locate:
${itemList}`
      : `You are locating specific objects or writing spots in a Cambridge Young Learners English (YLE) Listening Part 5 illustration.
Return the tight bounding box [ymin, xmin, ymax, xmax] (normalized 0 to 1000) for EACH item listed below.
Match every id exactly once.

Items to locate:
${itemList}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              inline_data: {
                mime_type: mimeType,
                data: imageBytes.toString("base64"),
              },
            },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              id: { type: "STRING" },
              box_2d: {
                type: "ARRAY",
                items: { type: "NUMBER" },
                minItems: 4,
                maxItems: 4,
              },
            },
            required: ["id", "box_2d"],
          },
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }

  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Gemini API returned empty content.");
  }

  return JSON.parse(rawText) as DetectedBox[];
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const force = args.includes("--force");
  const examArgIdx = args.indexOf("--exam");
  const examFilter = examArgIdx >= 0 ? args[examArgIdx + 1] : undefined;
  const modelArgIdx = args.indexOf("--model");
  const model = (modelArgIdx >= 0 ? args[modelArgIdx + 1] : undefined) || DEFAULT_MODEL;
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  console.log(
    `=== NEXIS YLE AI Vision Auto-Annotator (mode=${apply ? "APPLY" : "DRY-RUN"}, model=${model}) ===\n`,
  );

  if (apply && !apiKey) {
    console.error(
      "Missing GEMINI_API_KEY. Add GEMINI_API_KEY=<your-key> to esl-exam-web/.env.local or your shell environment and re-run with --apply.",
    );
    process.exitCode = 1;
    return;
  }

  let candidateParts = 0;
  let updatedParts = 0;

  for (const level of YLE_LEVELS) {
    const dir = path.join(EXAMS_ROOT, level);
    if (!fs.existsSync(dir)) continue;

    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const rel = `${level}/${file.replace(/\.json$/, "")}`;
      if (examFilter && examFilter !== rel && examFilter !== file.replace(/\.json$/, "")) {
        continue;
      }

      const filePath = path.join(dir, file);
      const exam = JSON.parse(fs.readFileSync(filePath, "utf8")) as ExamData;
      let examModified = false;

      for (const part of exam.parts) {
        const q = part.questions[0];
        if (!q) continue;

        if (q.type === "image_pin_matching" && (force || hasPlaceholderPins(q))) {
          candidateParts += 1;
          const imgRel = (q.imagePath ?? part.imagePath ?? "").replace(/^\/+/, "");
          const imgAbs = path.join(PUBLIC_ROOT, imgRel);
          console.log(
            `[CANDIDATE] ${rel} > ${part.id} (pins=${q.targets.length}, img=${imgRel})`,
          );

          if (!apply) continue;
          if (!fs.existsSync(imgAbs)) {
            console.error(`   SKIP: image not found at ${imgAbs}`);
            continue;
          }

          const boxes = await detectBoxesWithGemini({
            apiKey: apiKey!,
            model,
            imageAbsPath: imgAbs,
            taskKind: "people_pins",
            items: q.targets.map((t) => ({
              id: t.id,
              description: t.note ?? t.id,
            })),
          });
          const byId = new Map(boxes.map((b) => [b.id, b.box_2d]));
          for (const target of q.targets) {
            const box = byId.get(target.id);
            if (!box) continue;
            const pt = box2dToPinPercent(box);
            target.x = pt.x;
            target.y = pt.y;
          }

          const errs = validatePinQuestion(q, `${rel}/${part.id}`);
          if (errs.length > 0) {
            console.error(`   VALIDATION FAILED: ${errs.join("; ")}`);
            continue;
          }
          examModified = true;
          updatedParts += 1;
          console.log(`   UPDATED ${q.targets.length} pin(s) — ready for quick review in Studio.`);
        }

        if (q.type === "image_color_drop" && (force || hasPlaceholderZones(q))) {
          candidateParts += 1;
          const imgRel = (q.imagePath ?? part.imagePath ?? "").replace(/^\/+/, "");
          const imgAbs = path.join(PUBLIC_ROOT, imgRel);
          console.log(
            `[CANDIDATE] ${rel} > ${part.id} (zones=${q.zones.length}, img=${imgRel})`,
          );

          if (!apply) continue;
          if (!fs.existsSync(imgAbs)) {
            console.error(`   SKIP: image not found at ${imgAbs}`);
            continue;
          }

          const boxes = await detectBoxesWithGemini({
            apiKey: apiKey!,
            model,
            imageAbsPath: imgAbs,
            taskKind: "object_zones",
            items: q.zones.map((z) => ({
              id: z.id,
              description: z.note ?? z.id,
            })),
          });
          const byId = new Map(boxes.map((b) => [b.id, b.box_2d]));
          for (const zone of q.zones) {
            const box = byId.get(zone.id);
            if (!box) continue;
            const rect = box2dToZonePercent(box);
            zone.x = rect.x;
            zone.y = rect.y;
            zone.w = rect.w;
            zone.h = rect.h;
          }

          const errs = validateColorQuestion(q, `${rel}/${part.id}`);
          if (errs.length > 0) {
            console.error(`   VALIDATION FAILED: ${errs.join("; ")}`);
            continue;
          }
          examModified = true;
          updatedParts += 1;
          console.log(`   UPDATED ${q.zones.length} zone(s) — ready for quick review in Studio.`);
        }
      }

      if (examModified) {
        fs.writeFileSync(filePath, JSON.stringify(exam, null, 2) + "\n", "utf8");
      }
    }
  }

  console.log(
    `\nSummary: ${candidateParts} placeholder spatial part(s) found, ${updatedParts} updated.`,
  );
  if (!apply && candidateParts > 0) {
    console.log(
      "Run with `GEMINI_API_KEY=... npm run annotate:yle -- --apply` to auto-detect coordinates, then review in Studio.",
    );
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith(path.join("scripts", "auto-annotate-yle.ts"));
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
