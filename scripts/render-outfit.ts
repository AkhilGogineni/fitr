/**
 * Render one outfit, end to end, and drop the result somewhere you can open it.
 *
 *     npm run render -- --file public/x/tee.png --file public/x/jeans.png
 *     npm run render -- --outfit <uuid>
 *     npm run render -- --latest
 *
 * The `--file` form is the one to start with: it needs nothing but the identity
 * sheets and a couple of cutout PNGs, so the pipeline can be proved before the
 * database is involved at all. `--outfit` pulls a real outfit and its items, and
 * needs `SUPABASE_SERVICE_ROLE_KEY` — a script has no session to act under, so
 * RLS would refuse every row.
 *
 * Deliberately writes a file rather than a row. This is the thing that answers
 * "is this good enough to build on", and that question is answered by looking,
 * which means the fastest possible path from a change to a picture. The database
 * write belongs in the app, once the answer is yes.
 *
 * Nothing here is silent. A missing sheet, a refused request, an empty response
 * — each one exits non-zero and says which, because the failure mode that costs
 * real time is a render that looks plausible and is of the wrong thing.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";

import { createClient } from "@supabase/supabase-js";

import { buildOutfitPrompt, type PromptItem } from "@/lib/render/prompt";
import { outfitPromptHash } from "@/lib/render/hash";
import { resolveProvider } from "@/lib/render/provider";
import { RenderError, type RenderImage } from "@/lib/render/types";
import { BODY_SHEET, FACE_SHEET, sheetFingerprint } from "./build-sheets";
import type { Category } from "@/lib/garments";

const OUT_DIR = "renders";

type Args = { files: string[]; outfit?: string; latest: boolean; pose?: string };

function parseArgs(argv: string[]): Args {
  const args: Args = { files: [], latest: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--file") args.files.push(argv[++i]);
    else if (argv[i] === "--outfit") args.outfit = argv[++i];
    else if (argv[i] === "--latest") args.latest = true;
    else if (argv[i] === "--pose") args.pose = argv[++i];
  }
  return args;
}

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function imageFromFile(path: string, role: RenderImage["role"]): RenderImage {
  if (!existsSync(path)) {
    console.error(`Missing image: ${path}`);
    process.exit(1);
  }
  const ext = extname(path).toLowerCase();
  const mimeType = MIME[ext];
  if (!mimeType) {
    console.error(`Unsupported image type "${ext}" for ${path}. Use png, jpg or webp.`);
    process.exit(1);
  }
  return { mimeType, data: readFileSync(path), role, label: basename(path) };
}

/** The two sheets, refused loudly if `npm run sheets` has not been run. */
function identityImages(): RenderImage[] {
  if (!existsSync(FACE_SHEET) || !existsSync(BODY_SHEET)) {
    console.error(
      "No identity sheets yet.\n" +
        `  Put 6 face photos and 3 full-body photos in identity-ref/ (face-1.jpg…, body-1.jpg…)\n` +
        "  then run: npm run sheets",
    );
    process.exit(1);
  }
  // Face first, then body: `buildOutfitPrompt` describes them in that order.
  return [
    imageFromFile(FACE_SHEET, "identity"),
    imageFromFile(BODY_SHEET, "identity"),
  ];
}

type Loaded = {
  items: PromptItem[];
  garments: RenderImage[];
  garmentKeys: string[];
  label: string;
};

/** Local files, with the category guessed from the filename. Enough for a spike. */
function loadFromFiles(files: string[]): Loaded {
  const guess = (name: string): Category => {
    const n = name.toLowerCase();
    if (/jean|trouser|pant|short|skirt|chino/.test(n)) return "bottom";
    if (/shoe|sneaker|boot|sandal|trainer/.test(n)) return "shoes";
    if (/jacket|coat|hoodie|parka|blazer/.test(n)) return "outerwear";
    if (/sock/.test(n)) return "socks";
    return "top";
  };
  return {
    label: "files",
    garments: files.map((file) => imageFromFile(file, "garment")),
    garmentKeys: files.map((file) =>
      createHash("sha256").update(readFileSync(file)).digest("hex"),
    ),
    items: files.map((file) => {
      const stem = basename(file, extname(file)).replace(/[-_]+/g, " ");
      return {
        category: guess(file),
        subcategory: stem,
        brand: null,
        colors: [],
        pattern: null,
        material: null,
      };
    }),
  };
}

async function loadFromOutfit(outfitId: string | undefined): Promise<Loaded> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const base = process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;
  if (!url || !key) {
    console.error(
      "--outfit needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.\n" +
        "  (A script has no session, so RLS refuses every row without the service role.)\n" +
        "  Use --file for a run that needs no database.",
    );
    process.exit(1);
  }

  const db = createClient(url, key, { auth: { persistSession: false } });

  let id = outfitId;
  if (!id) {
    const { data, error } = await db
      .from("outfits")
      .select("id, name")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`Could not read outfits: ${error.message}`);
    if (!data) throw new Error("No outfits in the database yet.");
    id = data.id as string;
    console.log(`Latest outfit: ${data.name ?? id}`);
  }

  const { data: slots, error } = await db
    .from("outfit_slots")
    .select(
      "layer, items:item_id (category, subcategory, brand, colors, pattern, material, image_cutout_key)",
    )
    .eq("outfit_id", id);
  if (error) throw new Error(`Could not read slots: ${error.message}`);

  const rows = (slots ?? [])
    .map((slot) => slot.items as unknown as (PromptItem & { image_cutout_key: string }) | null)
    .filter((row): row is PromptItem & { image_cutout_key: string } => Boolean(row));

  if (rows.length === 0) {
    throw new Error(`Outfit ${id} has no filled slots — nothing to put on anyone.`);
  }

  const garments: RenderImage[] = [];
  for (const row of rows) {
    const href = `${(base ?? "").replace(/\/$/, "")}/${row.image_cutout_key}`;
    const response = await fetch(href);
    if (!response.ok) {
      throw new Error(`Cutout ${row.image_cutout_key} returned ${response.status} from R2.`);
    }
    garments.push({
      mimeType: response.headers.get("content-type") ?? "image/png",
      data: Buffer.from(await response.arrayBuffer()),
      role: "garment",
      label: row.subcategory ?? row.category,
    });
  }

  return {
    label: id,
    items: rows,
    garments,
    garmentKeys: rows.map((row) => row.image_cutout_key),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.files.length === 0 && !args.outfit && !args.latest) {
    console.error(
      "Nothing to render.\n" +
        "  npm run render -- --file tee.png --file jeans.png\n" +
        "  npm run render -- --outfit <uuid>\n" +
        "  npm run render -- --latest",
    );
    process.exit(1);
  }

  const identity = identityImages();
  const loaded =
    args.files.length > 0 ? loadFromFiles(args.files) : await loadFromOutfit(args.outfit);

  const prompt = buildOutfitPrompt(loaded.items, { pose: args.pose });
  const provider = resolveProvider();

  // Same hash the app will store on outfit_renders, computed the same way, so
  // the script and the app agree on when a cached render has gone stale.
  const promptHash = outfitPromptHash({
    prompt,
    provider: provider.name,
    model: provider.model,
    identityFingerprint: sheetFingerprint(),
    garmentKeys: loaded.garmentKeys,
  });

  console.log(`\n${"─".repeat(60)}\n${prompt}\n${"─".repeat(60)}`);
  console.log(
    `${loaded.garments.length} garments · ${provider.name}/${provider.model} · hash ${promptHash}\n`,
  );

  const result = await provider.render({
    prompt,
    images: [...identity, ...loaded.garments],
  });

  mkdirSync(OUT_DIR, { recursive: true });
  const ext = result.mimeType === "image/png" ? "png" : "jpg";
  const out = join(OUT_DIR, `${loaded.label}-${promptHash}.${ext}`);
  writeFileSync(out, result.data);

  console.log(`${out}  (${(result.data.length / 1024).toFixed(0)} kB, ${result.elapsedMs}ms)`);
}

main().catch((error) => {
  if (error instanceof RenderError) {
    console.error(`\nRender failed [${error.provider}]: ${error.message}`);
  } else {
    console.error(error);
  }
  process.exit(1);
});
