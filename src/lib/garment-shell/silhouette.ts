/**
 * Measuring a garment's shape from its own cutout.
 *
 * This exists because of a specific hole. `removeBackground` hands back a
 * transparent PNG and a bounding box, and nothing else — no idea where the
 * collar, the shoulder line, or the hem sits inside that frame. Everything
 * downstream that wants to put a garment *on a body* has had to guess, and the
 * first mannequin guessed with one hardcoded box per category, which is why a
 * cropped tee and a long coat both landed in `top: 0.12, height: 0.35`.
 *
 * What comes out of here are ratios, never pixels. A ratio survives the things
 * that vary wildly between two photos of the same wardrobe — crop, resolution,
 * how far back you stood — and those are exactly the things a pixel measurement
 * would encode as if they were facts about the garment.
 *
 * The scale reference is the garment's width at its top edge — the shoulder line
 * on a top, the waistband on a bottom. That's where a garment meets a body, so
 * it's the one span that has to match a person to be wearable at all.
 *
 * Two other references were tried and are worth knowing about, because both
 * look obviously right until you measure something. The widest row picks up the
 * sleeve tips, so one t-shirt measures two different lengths depending on
 * whether its sleeves were arranged down or spread out. The median width across
 * the middle band avoids that, but a long-sleeved coat hanging with its sleeves
 * down has sleeves running through the whole middle band — so a coat came back
 * measuring 1.18 when it was really 2.0, and rendered at knee length as if it
 * were a jacket. Sleeves start below the shoulder line and stay there.
 *
 * Pure arithmetic over an alpha channel — no model, no network, a millisecond
 * on a 1024px cutout. Safe to import anywhere; the browser-only entry points
 * live at the bottom and are the only things that touch `createImageBitmap`.
 */

/** Alpha at or above this counts as garment. Below it is background or matte fringe. */
const ALPHA_SOLID = 128;

/** Pixels between these two are the soft matte rim — a wide one means a bad cut. */
const ALPHA_FAINT = 16;

/** Row-width buckets in the stored profile. 32 is enough to see a waist. */
const PROFILE_BUCKETS = 32;

/** Below this, treat the ratios as unusable and fall back to category defaults. */
export const MIN_TRUSTED_CONFIDENCE = 0.5;

export type SilhouetteWarning =
  /** A hanger hook was detected above the garment and excluded from the measurements. */
  | "hanger-trimmed"
  /** Mass is packed too densely into the bounding box to be a hanging garment. */
  | "folded"
  /** The garment's centre of mass sits off the centre of its own bounding box. */
  | "off-axis"
  /** A wide band of half-transparent pixels — low contrast against the background. */
  | "faint-edges"
  /** Too few pixels to measure anything from. */
  | "tiny";

/**
 * A garment's proportions, all divided through by its shoulder width.
 *
 * Read "shoulder" as "waistband" for anything in the `bottom` category — the
 * measurement is the same one (the garment's width at its top edge), only the
 * anatomy it names differs.
 */
export type SilhouetteRatios = {
  /** Height ÷ shoulder width. ~0.7 crop top, ~1.3 tee, ~2.0 long coat, ~2.9 jeans. */
  lengthRatio: number;
  /** Narrowest point below the shoulders ÷ shoulder width. Below 1 is a fitted cut. */
  waistRatio: number;
  /** Hem width ÷ shoulder width. Above 1 flares out, below 1 tapers in. */
  hemRatio: number;
  /** Widest row ÷ shoulder width. How far sleeves reach past the body; ~1 sleeveless. */
  sleeveRatio: number;
  /** Row width ÷ widest row, top to bottom, in 32 buckets. A shape signature. */
  profile: number[];
  /** 0–1. Below MIN_TRUSTED_CONFIDENCE, don't derive geometry from this. */
  confidence: number;
  /** What looked wrong. Shown to the user rather than silently swallowed. */
  warnings: SilhouetteWarning[];
};

type RowSpan = { left: number; right: number; count: number };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, places = 3) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

/**
 * The measurement itself.
 *
 * `alpha` is one byte per pixel in row-major order — not RGBA. Use
 * `ratiosFromImageData` if what you have is a canvas readback.
 *
 * Returns null when there is no garment to measure at all (a fully transparent
 * image, or a cut that failed). Everything else comes back with a confidence
 * attached rather than throwing, because a low-confidence measurement plus a
 * warning is more useful to a review UI than an exception.
 */
export function measureSilhouette(
  alpha: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): SilhouetteRatios | null {
  if (width < 2 || height < 2 || alpha.length < width * height) return null;

  const warnings: SilhouetteWarning[] = [];

  // One pass for everything the rest of the function needs: per-row extents,
  // total covered area, the centroid, and how much of the image is stuck in the
  // half-transparent band that signals a bad matte.
  const rows: RowSpan[] = new Array(height);
  let covered = 0;
  let faint = 0;
  let sumX = 0;
  let top = -1;
  let bottom = -1;

  for (let y = 0; y < height; y += 1) {
    let left = -1;
    let right = -1;
    let count = 0;
    const base = y * width;

    for (let x = 0; x < width; x += 1) {
      const a = alpha[base + x];
      if (a >= ALPHA_SOLID) {
        if (left < 0) left = x;
        right = x;
        count += 1;
        sumX += x;
      } else if (a >= ALPHA_FAINT) {
        faint += 1;
      }
    }

    rows[y] = { left, right, count };
    covered += count;
    if (count > 0) {
      if (top < 0) top = y;
      bottom = y;
    }
  }

  if (covered === 0 || top < 0) return null;

  const rowWidth = (y: number) => (rows[y].left < 0 ? 0 : rows[y].right - rows[y].left + 1);

  let widest = 0;
  for (let y = top; y <= bottom; y += 1) widest = Math.max(widest, rowWidth(y));
  if (widest < 2) return null;

  // --- Hanger hook -------------------------------------------------------
  //
  // Intake tells people to shoot "on a hanger, blank wall, same spot each
  // time", so this is the normal case, not an edge case. The hook survives
  // matting and sits above the true collar, so leaving it in stretches the
  // measured height by however tall the hook is — on a cropped garment that is
  // a third of its length.
  //
  // The crossbar is a separate problem and is not solved here. It can be wider
  // than a small garment's shoulder seam, and nothing below tells it apart from
  // the shoulders. What keeps it from setting the scale is that the shoulder
  // width is a median over the top eighth of the garment rather than a maximum,
  // and a crossbar is only a few rows deep.
  //
  // A hook is narrow *and* short. A turtleneck collar is narrow but a chunk of
  // the garment, so the height test spares it. The two costs here aren't
  // symmetric: trimming a collar by mistake loses a few percent of length,
  // while keeping a hook can double it — so this leans toward trimming.
  const plateau = 0.45 * widest;
  const hookMaxWidth = 0.25 * widest;
  let measuredTop = top;

  let plateauStart = top;
  while (plateauStart <= bottom && rowWidth(plateauStart) < plateau) plateauStart += 1;

  if (plateauStart > top && plateauStart <= bottom) {
    let capWidest = 0;
    for (let y = top; y < plateauStart; y += 1) capWidest = Math.max(capWidest, rowWidth(y));
    const capHeight = plateauStart - top;

    if (capWidest <= hookMaxWidth && capHeight <= 0.28 * (bottom - top + 1)) {
      measuredTop = plateauStart;
      warnings.push("hanger-trimmed");
    }
  }

  const boxHeight = bottom - measuredTop + 1;
  let boxLeft = width;
  let boxRight = 0;
  for (let y = measuredTop; y <= bottom; y += 1) {
    if (rows[y].left < 0) continue;
    boxLeft = Math.min(boxLeft, rows[y].left);
    boxRight = Math.max(boxRight, rows[y].right);
  }
  const boxWidth = boxRight - boxLeft + 1;

  if (boxHeight < 32 || boxWidth < 32) warnings.push("tiny");

  // --- Landmarks ---------------------------------------------------------
  //
  // The shoulder line is the median row extent across the top eighth of the
  // garment. Median rather than max so a couple of stray rows of matte fringe
  // don't set the scale for everything else, and the top eighth specifically
  // because sleeves start at the shoulder and travel *down* — so they are never
  // in it, however they were arranged.
  const capTo = measuredTop + Math.max(2, Math.round(boxHeight * 0.12));
  const cap: number[] = [];
  for (let y = measuredTop; y <= Math.min(capTo, bottom); y += 1) {
    const w = rowWidth(y);
    if (w > 0) cap.push(w);
  }
  cap.sort((a, b) => a - b);
  const shoulderWidth = cap.length > 0 ? cap[Math.floor(cap.length / 2)] : widest;
  if (shoulderWidth < 2) return null;

  // The hem is averaged over a few rows rather than read off the final one,
  // which is usually a single ragged line of fringe.
  const edgeRows = Math.max(1, Math.round(boxHeight * 0.04));
  let hemTotal = 0;
  let hemSeen = 0;
  for (let i = 0; i < edgeRows; i += 1) {
    const y = bottom - i;
    if (y < measuredTop) break;
    hemTotal += rowWidth(y);
    hemSeen += 1;
  }
  const hemWidth = hemSeen > 0 ? hemTotal / hemSeen : shoulderWidth;

  // The narrowest row between the shoulders and the hem, which is the waist on
  // anything shaped and simply the body width on anything boxy.
  let waistWidth = Number.POSITIVE_INFINITY;
  let bodyWidest = 0;
  for (let y = measuredTop; y <= bottom; y += 1) {
    const w = rowWidth(y);
    if (w <= 0) continue;
    bodyWidest = Math.max(bodyWidest, w);
    if (y > capTo && y < bottom - edgeRows) waistWidth = Math.min(waistWidth, w);
  }
  if (!Number.isFinite(waistWidth)) waistWidth = shoulderWidth;

  // --- Confidence --------------------------------------------------------
  const boxArea = boxWidth * boxHeight;
  const fill = boxArea > 0 ? covered / boxArea : 0;

  // How much the garment's width varies down its own length, and how far each
  // row's centre wanders off the axis. Both are computed here because both
  // confidence checks below need them.
  let solidSum = 0;
  let solidSumSq = 0;
  let centreSum = 0;
  let centreSumSq = 0;
  let sampled = 0;
  for (let y = measuredTop; y <= bottom; y += 1) {
    const extent = rowWidth(y);
    if (extent <= 0) continue;
    const solidity = rows[y].count / extent;
    solidSum += solidity;
    solidSumSq += solidity * solidity;
    const centre = (rows[y].left + rows[y].right) / 2;
    centreSum += centre;
    centreSumSq += centre * centre;
    sampled += 1;
  }
  const sd = (sum: number, sumSq: number) =>
    sampled > 0 ? Math.sqrt(Math.max(0, sumSq / sampled - (sum / sampled) ** 2)) : 0;
  const flatness = sd(solidSum, solidSumSq);
  const centreDrift = boxWidth > 0 ? sd(centreSum, centreSumSq) / boxWidth : 0;

  // A folded flat-lay is a rectangle: it fills its own bounding box almost
  // completely *and* its width barely changes from top to bottom. A hanging
  // garment fails at least one of those — sleeves leave empty triangles, legs
  // leave a gap. Both conditions are needed: a pair of straight trousers fills
  // nearly as much of its box as a folded jumper does, and is told apart only
  // by the gap between the legs showing up in the solidity.
  //
  // Nothing downstream can recover from this one. Folding stacks the hem into
  // the same scanlines as the shoulders, and no row profile can separate them.
  // It can only be flagged.
  if (fill > 0.88 && flatness < 0.035) warnings.push("folded");

  // Two ways of catching a garment that isn't square-on. The centroid drifting
  // off the bounding box's centre catches a sleeve folded across the chest; the
  // row centres drifting catches a garment hanging at a slant, which the
  // centroid test misses entirely because the bounding box leans with it.
  const centroidX = sumX / covered;
  const centroidDrift = Math.abs(centroidX - (boxLeft + boxWidth / 2)) / boxWidth;
  const skew = Math.max(centroidDrift, centreDrift);
  if (skew > 0.05) warnings.push("off-axis");

  // A clean cut has a one-or-two-pixel soft rim. A black garment shot against
  // the dark ground gives RMBG almost no luminance edge to find, and the matte
  // erodes inward as a wide band of partial alpha — which moves the measured
  // width of a garment that never changed.
  const faintFraction = faint / (covered + faint);
  if (faintFraction > 0.15) warnings.push("faint-edges");

  let confidence = 1;
  if (warnings.includes("folded")) confidence *= 0.3;
  if (warnings.includes("tiny")) confidence *= 0.4;
  confidence *= 1 - clamp((skew - 0.02) / 0.14, 0, 0.7);
  confidence *= 1 - clamp((faintFraction - 0.15) / 0.35, 0, 0.5);

  // --- Profile -----------------------------------------------------------
  const profile: number[] = new Array(PROFILE_BUCKETS);
  for (let i = 0; i < PROFILE_BUCKETS; i += 1) {
    const from = measuredTop + Math.floor((i * boxHeight) / PROFILE_BUCKETS);
    const to = measuredTop + Math.floor(((i + 1) * boxHeight) / PROFILE_BUCKETS);
    let total = 0;
    let seen = 0;
    for (let y = from; y < Math.max(to, from + 1) && y <= bottom; y += 1) {
      total += rowWidth(y);
      seen += 1;
    }
    profile[i] = seen > 0 ? round(total / seen / bodyWidest, 3) : 0;
  }

  return {
    lengthRatio: round(boxHeight / shoulderWidth),
    waistRatio: round(waistWidth / shoulderWidth),
    hemRatio: round(hemWidth / shoulderWidth),
    sleeveRatio: round(bodyWidest / shoulderWidth),
    profile,
    confidence: round(clamp(confidence, 0, 1)),
    warnings,
  };
}

/** Reads the alpha channel out of an RGBA canvas readback and measures it. */
export function ratiosFromImageData(image: ImageData): SilhouetteRatios | null {
  const { data, width, height } = image;
  const alpha = new Uint8Array(width * height);
  for (let i = 0, p = 3; i < alpha.length; i += 1, p += 4) alpha[i] = data[p];
  return measureSilhouette(alpha, width, height);
}

/**
 * Measures a transparent PNG.
 *
 * Browser only. Used by the back-view path and the backfill, both of which have
 * a blob rather than the in-flight pixel buffer the cutter holds.
 */
export async function ratiosFromBlob(blob: Blob): Promise<SilhouetteRatios | null> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0);
    return ratiosFromImageData(context.getImageData(0, 0, bitmap.width, bitmap.height));
  } finally {
    bitmap.close();
  }
}

/** True when these ratios are worth deriving geometry from. */
export function isTrusted(ratios: SilhouetteRatios | null | undefined): ratios is SilhouetteRatios {
  return !!ratios && ratios.confidence >= MIN_TRUSTED_CONFIDENCE;
}

/**
 * Narrows a jsonb column back into ratios.
 *
 * Same posture as `coerceTags`: the row could predate this column, could have
 * been written by an older shape of this code, or could be hand-edited. Anything
 * that doesn't parse becomes null and the caller falls back to category
 * defaults, rather than a runtime error somewhere inside a render.
 */
export function coerceRatios(raw: unknown): SilhouetteRatios | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Record<string, unknown>;

  const num = (value: unknown, min: number, max: number): number | null => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
  };

  const lengthRatio = num(input.lengthRatio, 0.05, 20);
  const waistRatio = num(input.waistRatio, 0.05, 5);
  const hemRatio = num(input.hemRatio, 0.05, 10);
  const sleeveRatio = num(input.sleeveRatio, 0.05, 10);
  const confidence = num(input.confidence, 0, 1);

  if (lengthRatio === null || waistRatio === null || hemRatio === null) return null;

  return {
    lengthRatio,
    waistRatio,
    hemRatio,
    sleeveRatio: sleeveRatio ?? 1,
    profile: Array.isArray(input.profile)
      ? input.profile.map((v) => num(v, 0, 2) ?? 0).slice(0, PROFILE_BUCKETS)
      : [],
    confidence: confidence ?? 0,
    warnings: Array.isArray(input.warnings)
      ? (input.warnings.filter((w) => typeof w === "string") as SilhouetteWarning[])
      : [],
  };
}
