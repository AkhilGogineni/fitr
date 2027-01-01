/**
 * Measure the wardrobe you already have.
 *
 *     node --env-file=.env.local node_modules/.bin/tsx scripts/backfill-silhouettes.ts
 *     …or: npm run backfill:silhouettes -- --dry
 *
 * `silhouette_ratios` is measured during the cut, so every item added from now
 * on carries one. Everything added before migration 0006 does not, and without
 * it the mannequin falls back to a fixed box per category — which is the exact
 * behaviour this whole change exists to replace. This walks the unmeasured rows,
 * re-reads each cutout out of R2, and measures it.
 *
 * `--dry` measures and prints without writing, which is the way to see what the
 * thresholds in `silhouette.ts` make of a real wardrobe before committing the
 * numbers to rows.
 *
 * Two notes on how this reaches its data, both deliberate:
 *
 * It uses the service-role key, so it can see every row rather than one user's.
 * That's appropriate for a maintenance script the owner runs from a terminal
 * and is not appropriate anywhere else — `lib/supabase/admin.ts` is worth
 * reading on why. It builds its own client rather than importing that one,
 * because that module is marked `server-only` and would refuse to load here.
 *
 * It decodes PNGs with `sharp`, which is present as a transitive dependency of
 * `@huggingface/transformers` rather than something this project asked for. That
 * is a real if small risk — a future version of transformers could drop it — and
 * the tradeoff is not adding a native module to `dependencies` that would ship
 * to Vercel for the sake of a script that never runs there. If the import below
 * ever fails, `npm i -D sharp` is the fix.
 */
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

import {
  measureSilhouette,
  MIN_TRUSTED_CONFIDENCE,
  type SilhouetteRatios,
} from "@/lib/garment-shell/silhouette";

const DRY = process.argv.includes("--dry");

/** Enough to keep the network busy without opening a hundred sockets at once. */
const CONCURRENCY = 6;

function required(name: string) {
  const value = process.env[name];
  if (!value) {
    console.error(
      `\n  ${name} is not set.\n\n` +
        `  This script reads its configuration the same way the app does, but nothing\n` +
        `  loads .env.local for a bare script. Run it as:\n\n` +
        `    node --env-file=.env.local node_modules/.bin/tsx ${process.argv[1] ?? ""}\n`,
    );
    process.exit(1);
  }
  return value;
}

type Row = {
  id: string;
  category: string;
  subcategory: string | null;
  brand: string | null;
  image_cutout_key: string;
};

async function measure(base: string, row: Row): Promise<SilhouetteRatios | null> {
  const response = await fetch(`${base}/${row.image_cutout_key}`);
  if (!response.ok) throw new Error(`R2 returned ${response.status}`);

  const { data, info } = await sharp(Buffer.from(await response.arrayBuffer()))
    // A cutout is always RGBA, but an item re-cut by an older path might not be,
    // and a missing alpha channel would otherwise be read as garbage geometry.
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const alpha = new Uint8Array(info.width * info.height);
  for (let i = 0, p = info.channels - 1; i < alpha.length; i += 1, p += info.channels) {
    alpha[i] = data[p];
  }
  return measureSilhouette(alpha, info.width, info.height);
}

async function main() {
  const supabase = createClient(
    required("NEXT_PUBLIC_SUPABASE_URL"),
    required("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const base = required("R2_PUBLIC_BASE_URL").replace(/\/$/, "");

  const { data: rows, error } = await supabase
    .from("items")
    .select("id, category, subcategory, brand, image_cutout_key")
    .is("silhouette_ratios", null)
    .is("archived_at", null)
    .order("created_at", { ascending: true });

  if (error) {
    console.error(`\n  Could not read items: ${error.message}\n`);
    process.exit(1);
  }
  if (!rows || rows.length === 0) {
    console.log("\n  Every item already carries a measurement. Nothing to do.\n");
    return;
  }

  console.log(
    `\n  ${rows.length} unmeasured ${rows.length === 1 ? "item" : "items"}` +
      `${DRY ? "  ·  dry run, nothing will be written" : ""}\n`,
  );

  const tally = { trusted: 0, weak: 0, empty: 0, failed: 0 };
  const queue = [...(rows as Row[])];

  const worker = async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      const name = row.brand ?? row.subcategory ?? row.category;
      try {
        const ratios = await measure(base, row);

        if (!ratios) {
          tally.empty += 1;
          console.log(`    ·  ${name.padEnd(28).slice(0, 28)}  nothing measurable in the cutout`);
          continue;
        }

        const trusted = ratios.confidence >= MIN_TRUSTED_CONFIDENCE;
        if (trusted) tally.trusted += 1;
        else tally.weak += 1;

        console.log(
          `    ${trusted ? "✓" : "·"}  ${name.padEnd(28).slice(0, 28)}  ` +
            `length ${ratios.lengthRatio.toFixed(2).padStart(5)}  ` +
            `conf ${ratios.confidence.toFixed(2)}` +
            (ratios.warnings.length ? `  ${ratios.warnings.join(", ")}` : ""),
        );

        // Weak measurements are stored too, not dropped. `zoneFor` ignores
        // anything under the confidence floor, so a stored one changes no
        // rendering — but it's what lets the review grid say "couldn't measure
        // this, mark it yourself" rather than staying silent about it.
        if (!DRY) {
          const { error: writeError } = await supabase
            .from("items")
            .update({ silhouette_ratios: ratios })
            .eq("id", row.id);
          if (writeError) throw new Error(writeError.message);
        }
      } catch (cause) {
        tally.failed += 1;
        console.log(
          `    ✕  ${name.padEnd(28).slice(0, 28)}  ` +
            `${cause instanceof Error ? cause.message : String(cause)}`,
        );
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  console.log(
    `\n  ${tally.trusted} measured  ·  ${tally.weak} too uncertain to use  ·  ` +
      `${tally.empty} empty  ·  ${tally.failed} failed\n`,
  );
  if (tally.weak > 0) {
    console.log(
      `  The uncertain ones fall back to the category default and show a\n` +
        `  "mark it" prompt in the review grid at /wardrobe/add.\n`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
