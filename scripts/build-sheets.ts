/**
 * Compose the identity reference sheets, once.
 *
 *     npm run sheets
 *
 * Reads `identity-ref/face-*.jpg` and `identity-ref/body-*.jpg` — your own
 * photos, gitignored — and writes two composites next to them. When the owner
 * supplies prebuilt preview composites instead, copies those bytes into the
 * canonical sheet names without decoding or recomposing them.
 *
 * Sheets rather than nine separate attachments, for a reason that is a hard API
 * limit rather than a preference: reference images are capped per role, at
 * roughly four of a character. Nine loose photos would not fit, and dropping to
 * two would cost exactly the thing the extra angles buy — a face the model can
 * hold across many renders instead of re-inventing each time.
 *
 * Composed offline and cached because they never change between outfits, which
 * also keeps `sharp` off the request path. It is not a dependency of this
 * project; it arrives under Next, which is fine for a script that never ships.
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

export const REF_DIR = "identity-ref";
export const SHEET_DIR = join(REF_DIR, "_sheets");
export const FACE_SHEET = join(SHEET_DIR, "face-sheet.jpg");
export const BODY_SHEET = join(SHEET_DIR, "body-sheet.jpg");
const PREVIEW_FACE_SHEET = join(SHEET_DIR, "preview-face-sheet.jpg");
const PREVIEW_BODY_SHEET = join(SHEET_DIR, "preview-body-sheet.jpg");

/** Each face cell. Big enough that a freckle survives; small enough to stay cheap. */
const FACE_CELL = { width: 640, height: 640 };
/** Body cells are portrait, because the whole point of them is head-to-heel. */
const BODY_CELL = { width: 520, height: 1040 };

function sourcesIn(prefix: string): string[] {
  if (!existsSync(REF_DIR)) return [];
  return readdirSync(REF_DIR)
    .filter((name) => name.toLowerCase().startsWith(prefix))
    .filter((name) => /\.(jpe?g|png|webp|heic)$/i.test(name))
    .sort()
    .map((name) => join(REF_DIR, name));
}

/**
 * A tiled sheet, `cols` wide.
 *
 * `fit: "cover"` rather than `contain`: letterboxing every cell would spend a
 * meaningful share of the sheet's pixels on black bars, and these are portraits
 * — the crop takes background, not face.
 */
async function buildSheet(
  files: string[],
  cell: { width: number; height: number },
  cols: number,
  out: string,
): Promise<void> {
  // Never leave more dead cells than necessary: four faces read better as 2x2
  // than as a row of three with one orphan underneath, and the orphan row is
  // black pixels the model still has to look at.
  cols = Math.min(cols, files.length);
  const rows = Math.ceil(files.length / cols);
  const cells = await Promise.all(
    files.map((file) =>
      sharp(readFileSync(file)).resize(cell.width, cell.height, { fit: "cover" }).toBuffer(),
    ),
  );

  await sharp({
    create: {
      width: cell.width * Math.min(cols, files.length),
      height: cell.height * rows,
      channels: 3,
      background: { r: 20, g: 20, b: 20 },
    },
  })
    .composite(
      cells.map((input, index) => ({
        input,
        left: (index % cols) * cell.width,
        top: Math.floor(index / cols) * cell.height,
      })),
    )
    .jpeg({ quality: 92 })
    .toFile(out);
}

/** Fingerprints the exact sheet bytes sent to the model. */
export function sheetFingerprint(): string {
  const hash = createHash("sha256");
  for (const file of [FACE_SHEET, BODY_SHEET]) {
    hash.update(file).update(readFileSync(file));
  }
  return hash.digest("hex").slice(0, 12);
}

async function main() {
  const faces = sourcesIn("face");
  const bodies = sourcesIn("body");

  if (
    faces.length === 0 &&
    bodies.length === 0 &&
    existsSync(PREVIEW_FACE_SHEET) &&
    existsSync(PREVIEW_BODY_SHEET)
  ) {
    copyFileSync(PREVIEW_FACE_SHEET, FACE_SHEET);
    copyFileSync(PREVIEW_BODY_SHEET, BODY_SHEET);
    writeFileSync(join(SHEET_DIR, "fingerprint.txt"), sheetFingerprint() + "\n");

    console.log(`${FACE_SHEET}  copied from ${PREVIEW_FACE_SHEET}`);
    console.log(`${BODY_SHEET}  copied from ${PREVIEW_BODY_SHEET}`);
    console.log(`fingerprint ${sheetFingerprint()}`);
    return;
  }

  // Refused rather than degraded. A sheet built from two selfies produces a
  // render that looks like someone else, and looks like it worked.
  const problems: string[] = [];
  if (faces.length < 4) problems.push(`${faces.length} face photos in ${REF_DIR}/ (need at least 4, 6 is better)`);
  if (bodies.length < 2) problems.push(`${bodies.length} body photos in ${REF_DIR}/ (need at least 2, 3 is better)`);
  if (problems.length) {
    console.error("Cannot build reference sheets:\n  " + problems.join("\n  "));
    console.error(`\nName them ${REF_DIR}/face-1.jpg … face-6.jpg and ${REF_DIR}/body-1.jpg … body-3.jpg`);
    process.exit(1);
  }

  mkdirSync(SHEET_DIR, { recursive: true });
  const faceCols = faces.length <= 4 ? 2 : 3;
  await buildSheet(faces.slice(0, 6), FACE_CELL, faceCols, FACE_SHEET);
  // Bodies stay in one row whatever the count — they are read as a turntable,
  // and wrapping them breaks that reading.
  await buildSheet(bodies.slice(0, 4), BODY_CELL, 4, BODY_SHEET);
  writeFileSync(join(SHEET_DIR, "fingerprint.txt"), sheetFingerprint() + "\n");

  console.log(`${FACE_SHEET}  ${faces.length} faces`);
  console.log(`${BODY_SHEET}  ${bodies.length} bodies`);
  console.log(`fingerprint ${sheetFingerprint()}`);
}

if (process.argv[1]?.endsWith("build-sheets.ts")) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
