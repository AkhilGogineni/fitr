/**
 * Where a garment sits on the mannequin.
 *
 * The old answer was one hardcoded box per category, and it was wrong in two
 * separate ways that happened to cancel out for exactly one garment — a plain
 * t-shirt — and for nothing else.
 *
 * The first way is the obvious one: a crop top and a long coat are not the same
 * height, and a category can't tell them apart. The second is subtler. Those
 * boxes were `object-contain`ed, so a garment narrower than its box floated
 * somewhere inside it, and *how far* it floated depended on the garment's own
 * aspect ratio. The top of the box was never the top of the garment, which
 * meant even the one number the old code did control — where the shoulder line
 * lands — drifted per item.
 *
 * So: height comes from the measured `lengthRatio`, and width is then derived
 * from height so the box matches the garment's own aspect exactly. No
 * letterboxing, which makes the anchor mean what it says.
 *
 * The scale constants are calibrated against a *typical* item per category
 * rather than derived from anthropometry. Deriving them is a trap — a garment
 * photographed flat shows half a circumference where a body shows a diameter,
 * and the correction between those depends on how elliptical the body is at
 * that height. Calibrating instead means a typical tee renders exactly as it
 * always has, and only genuinely atypical items move.
 */

import type { Category } from "@/lib/garments";
import { isTrusted, type SilhouetteRatios } from "./silhouette";

/**
 * Body landmarks, read off the `viewBox="0 0 200 400"` in `mannequin-svg.tsx`
 * and expressed as fractions of the canvas. If that drawing changes, these move
 * with it — they are measurements of it, not independent constants.
 */
export const BODY = {
  shoulderY: 95 / 400,
  waistY: 195 / 400,
  hipY: 260 / 400,
  ankleY: 375 / 400,
  shoulderWidth: 90 / 200,
  /** The drawing is twice as tall as it is wide; converting between the two axes needs this. */
  aspect: 400 / 200,
} as const;

export type BodyZone = {
  /** Fraction of canvas height, from the top edge, where the garment begins. */
  top: number;
  /** Fraction of canvas height. */
  height: number;
  /** Fraction of canvas width. */
  width: number;
};

/**
 * What each category looked like before any of this existed.
 *
 * Still the answer for shoes, socks and accessories — a shoe's proportions say
 * nothing about where an ankle is, and `subcategory` is free text that lumps a
 * tote bag in with a necklace — and still the fallback for any item whose
 * measurement didn't come back trustworthy.
 */
const FALLBACK: Record<Category, BodyZone> = {
  top: { top: 0.2, height: 0.35, width: 0.55 },
  // 0.32 here was inherited from the first mannequin and was simply too short —
  // the waist sits at 48.8% and the ankle at 93.8%, so a pair of full-length
  // trousers is 45% of the figure, not 32%. It stopped mid-calf on everyone.
  bottom: { top: 0.47, height: 0.45, width: 0.32 },
  outerwear: { top: 0.19, height: 0.45, width: 0.58 },
  shoes: { top: 0.82, height: 0.16, width: 0.4 },
  socks: { top: 0.72, height: 0.14, width: 0.3 },
  accessory: { top: 0.08, height: 0.12, width: 0.25 },
};

/**
 * The three categories whose proportions we actually measure.
 *
 * `anchorY` is where the garment's own top edge lands on the body: the collar
 * for a top, the waistband for a bottom. `typicalLength` is the `lengthRatio` a
 * middle-of-the-road item in that category measures, and it's the divisor that
 * makes the whole thing self-calibrating — an item at exactly typical
 * reproduces `FALLBACK`, and everything else scales off it.
 *
 * The three numbers come from `npm run silhouette`, which measures synthetic
 * garments of known proportion. They are calibrations, not constants: if the
 * measurement in `silhouette.ts` ever changes what it anchors on, re-run the
 * bench and move these to whatever a typical item now reads.
 */
const MEASURED: Partial<Record<Category, { anchorY: number; typicalLength: number }>> = {
  // A crew collar rides a little above the shoulder seam.
  top: { anchorY: BODY.shoulderY - 0.035, typicalLength: 1.44 },
  // Outerwear sits over whatever it's covering, so it starts fractionally higher.
  outerwear: { anchorY: BODY.shoulderY - 0.048, typicalLength: 1.93 },
  bottom: { anchorY: BODY.waistY - 0.018, typicalLength: 2.89 },
};

/**
 * How far past the ankle a garment is allowed to hang.
 *
 * A mis-measured coat should look like a long coat, not like it fell off the
 * bottom of the card.
 */
const FLOOR = 0.98;

/**
 * The zone for one garment.
 *
 * Falls back to the category default whenever the ratios are missing (an item
 * from before this column existed) or untrusted (a folded flat-lay, a photo
 * shot off-axis). That's deliberate: the old fixed box is mediocre for
 * everything, which is a better failure than a confident box built on a
 * measurement we already know is wrong.
 */
export function zoneFor(
  category: Category,
  ratios: SilhouetteRatios | null | undefined,
): BodyZone {
  const fallback = FALLBACK[category] ?? FALLBACK.top;
  const measured = MEASURED[category];

  if (!measured || !isTrusted(ratios)) return fallback;

  const height = Math.min(
    fallback.height * (ratios.lengthRatio / measured.typicalLength),
    FLOOR - measured.anchorY,
  );

  // Width follows from height so the box is exactly the garment's aspect ratio.
  // `sleeveRatio / lengthRatio` is the cutout's own width-over-height, since
  // both were divided through by the same shoulder width when they were
  // measured; the `BODY.aspect` term converts the height fraction out of
  // canvas-height units and into canvas-width ones.
  const width = height * BODY.aspect * (ratios.sleeveRatio / ratios.lengthRatio);

  return {
    top: measured.anchorY,
    height,
    width: Math.min(width, 1),
  };
}

/**
 * Physical layering order, outermost last.
 *
 * There are two orders in this codebase and they disagree on purpose.
 * `LAYER_DEFAULTS` in `lib/outfits.ts` is a collage convention — accessories
 * ride on top so a watch isn't lost behind a coat. This one is what's actually
 * true of a dressed body, and it's the one anything drawing a body has to use.
 */
export const LAYER_ORDER: Record<Category, number> = {
  socks: 0,
  shoes: 1,
  bottom: 2,
  top: 3,
  outerwear: 4,
  accessory: 5,
};
