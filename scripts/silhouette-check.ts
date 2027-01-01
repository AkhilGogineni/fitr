/**
 * See what the silhouette measurement makes of a garment, without a camera.
 *
 *     npm run silhouette
 *
 * Same spirit as `styling-preview.ts`: a bench, not a test suite. It draws
 * synthetic alpha masks for garments whose true proportions are known by
 * construction, runs them through `measureSilhouette`, and prints both the
 * ratios and the body zone they produce — next to the zone the old fixed
 * per-category box would have produced for the same item.
 *
 * The reason this exists rather than a handful of real photos: every constant
 * in `silhouette.ts` is a calibration, the hanger threshold especially, and the
 * failure modes it guards against (a hook above the collar, a folded flat-lay,
 * an off-axis shot) are tedious to stage with a real camera and trivial to draw.
 * A synthetic mask can't tell you whether RMBG's matte is any good — only a
 * real photo does that — but it can tell you the arithmetic on top of it is
 * sound, which is the part that was going to be wrong silently.
 *
 * The last two cases are the ones worth watching. They are supposed to come
 * back with low confidence, and a green tick on either of them means the
 * confidence model has stopped doing its job.
 */
import {
  measureSilhouette,
  MIN_TRUSTED_CONFIDENCE,
  type SilhouetteRatios,
} from "@/lib/garment-shell/silhouette";
import { zoneFor } from "@/lib/garment-shell/placement";
import type { Category } from "@/lib/garments";

const W = 400;
const H = 700;

type Rect = { x: number; y: number; w: number; h: number };

function blank() {
  return new Uint8Array(W * H);
}

/** Fills a centred box. Everything below is drawn out of a few of these. */
function fill(buf: Uint8Array, { x, y, w, h }: Rect, value = 255) {
  for (let row = Math.max(0, y); row < Math.min(H, y + h); row += 1) {
    for (let col = Math.max(0, x); col < Math.min(W, x + w); col += 1) {
      buf[row * W + col] = value;
    }
  }
}

/** A tapering body panel: `topW` at the top edge, `botW` at the bottom. */
function taper(buf: Uint8Array, y: number, h: number, topW: number, botW: number, skew = 0) {
  for (let row = 0; row < h; row += 1) {
    const t = row / Math.max(1, h - 1);
    const w = Math.round(topW + (botW - topW) * t);
    const centre = W / 2 + skew * t;
    fill(buf, { x: Math.round(centre - w / 2), y: y + row, w, h: 1 });
  }
}

type Case = { name: string; category: Category; expect: string; draw: () => Uint8Array };

/**
 * Sleeves, drawn the way they hang rather than as rectangles.
 *
 * The first version of this bench drew them square, which left almost no empty
 * space under the arm — and that made a plain t-shirt fill 82% of its own
 * bounding box, tripping the folded-flat-lay check on every single garment. A
 * fixture that isn't shaped like the real thing tests the wrong constants.
 */
function sleeve(buf: Uint8Array, shoulderX: number, y: number, len: number, reach: number, dir: 1 | -1) {
  const depth = 58;
  for (let i = 0; i < len; i += 1) {
    const t = i / Math.max(1, len - 1);
    const out = Math.round(t * reach);
    const inner = shoulderX - dir * Math.round(depth * (1 - t * 0.35));
    const outer = shoulderX + dir * out;
    const left = Math.min(inner, outer);
    fill(buf, { x: left, y: y + i, w: Math.abs(outer - inner), h: 1 });
  }
}

const CASES: Case[] = [
  {
    name: "t-shirt",
    category: "top",
    expect: "the calibration point — should land on today's fixed box",
    draw() {
      const b = blank();
      taper(b, 60, 300, 200, 188);
      sleeve(b, 300, 62, 96, 26, 1);
      sleeve(b, 100, 62, 96, 26, -1);
      return b;
    },
  },
  {
    name: "crop top",
    category: "top",
    expect: "same shoulders, half the length — must stop above the waist",
    draw() {
      const b = blank();
      taper(b, 60, 148, 200, 196);
      sleeve(b, 300, 62, 78, 24, 1);
      sleeve(b, 100, 62, 78, 24, -1);
      return b;
    },
  },
  {
    name: "long coat",
    category: "outerwear",
    expect: "reaches past the knee, and must not fall off the card",
    draw() {
      const b = blank();
      taper(b, 40, 470, 214, 252);
      sleeve(b, 320, 44, 300, 30, 1);
      sleeve(b, 80, 44, 300, 30, -1);
      return b;
    },
  },
  {
    name: "straight jeans",
    category: "bottom",
    expect: "waistband anchored, hem near the ankle",
    draw() {
      const b = blank();
      fill(b, { x: 128, y: 60, w: 144, h: 96 }); // waistband and seat
      for (let i = 0; i < 320; i += 1) {
        // Integer halves throughout. A fractional gap here put fractional
        // indices into the buffer, which write nowhere at all — the legs came
        // out lopsided and the whole pair read as shot off-axis.
        const half = 3 + Math.round((i / 320) * 11); // legs part toward the hem
        fill(b, { x: 128, y: 156 + i, w: 72 - half, h: 1 });
        fill(b, { x: 200 + half, y: 156 + i, w: 72 - half, h: 1 });
      }
      return b;
    },
  },
  {
    name: "t-shirt on a hanger",
    category: "top",
    expect: "hook trimmed — must measure identically to the bare t-shirt",
    draw() {
      const b = blank();
      fill(b, { x: 196, y: 4, w: 8, h: 52 }); // hook
      taper(b, 60, 300, 200, 188);
      sleeve(b, 300, 62, 96, 26, 1);
      sleeve(b, 100, 62, 96, 26, -1);
      return b;
    },
  },
  {
    name: "folded flat-lay",
    category: "top",
    expect: "UNMEASURABLE — confidence must come back low",
    draw() {
      const b = blank();
      fill(b, { x: 80, y: 200, w: 240, h: 210 });
      return b;
    },
  },
  {
    name: "shot off-axis",
    category: "top",
    expect: "SKEWED — confidence must come back low",
    draw() {
      const b = blank();
      taper(b, 60, 300, 200, 188, 130);
      sleeve(b, 300, 62, 96, 26, 1);
      sleeve(b, 100, 62, 96, 26, -1);
      return b;
    },
  },
];

function bar(value: number, width = 18) {
  const filled = Math.round(Math.min(1, Math.max(0, value)) * width);
  return "█".repeat(filled) + "·".repeat(width - filled);
}

function line(label: string, value: string) {
  return `    ${label.padEnd(13)} ${value}`;
}

function report(name: string, category: Category, expect: string, r: SilhouetteRatios | null) {
  console.log(`\n  ${name}  ·  ${category}`);
  console.log(`    ${expect}`);

  if (!r) {
    console.log(line("result", "nothing measurable"));
    return;
  }

  const trusted = r.confidence >= MIN_TRUSTED_CONFIDENCE;
  const zone = zoneFor(category, r);
  const fallback = zoneFor(category, null);

  console.log(
    line(
      "ratios",
      `length ${r.lengthRatio.toFixed(2)}  waist ${r.waistRatio.toFixed(2)}  ` +
        `hem ${r.hemRatio.toFixed(2)}  sleeve ${r.sleeveRatio.toFixed(2)}`,
    ),
  );
  console.log(
    line("confidence", `${bar(r.confidence)} ${r.confidence.toFixed(2)}  ${trusted ? "trusted" : "IGNORED"}`),
  );
  if (r.warnings.length) console.log(line("warnings", r.warnings.join(", ")));

  const pc = (v: number) => `${(v * 100).toFixed(1)}%`;
  console.log(
    line(
      "zone",
      `top ${pc(zone.top)}  height ${pc(zone.height)}  width ${pc(zone.width)}` +
        `   →  hem sits at ${pc(zone.top + zone.height)}`,
    ),
  );
  if (trusted) {
    console.log(
      line("was", `top ${pc(fallback.top)}  height ${pc(fallback.height)}  width ${pc(fallback.width)}`),
    );
  }
}

console.log("\n  Body landmarks, for reading the numbers above:");
console.log("    shoulders 23.8%   waist 48.8%   hips 65.0%   ankle 93.8%");

for (const c of CASES) {
  report(c.name, c.category, c.expect, measureSilhouette(c.draw(), W, H));
}

console.log("");
