import "server-only";

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { SupabaseClient } from "@supabase/supabase-js";

import { publicUrlFor, putObject } from "@/lib/r2";
import { createClient, getUser } from "@/lib/supabase/server";
import { buildOutfitPrompt, type PromptItem } from "./prompt";
import { outfitPromptHash } from "./hash";
import { resolveProvider } from "./provider";
import { RenderError, type RenderImage, type RenderResult } from "./types";

const SHEET_DIR = join("identity-ref", "_sheets");
const FACE_SHEET = join(SHEET_DIR, "face-sheet.jpg");
const BODY_SHEET = join(SHEET_DIR, "body-sheet.jpg");
const FACE_SHEET_PATH = join(process.cwd(), "identity-ref", "_sheets", "face-sheet.jpg");
const BODY_SHEET_PATH = join(process.cwd(), "identity-ref", "_sheets", "body-sheet.jpg");
/** Gemini's installed interactions API caps object references at ten. */
const MAX_GARMENTS = 10;

type OutfitItem = PromptItem & { image_cutout_key: string };

type PreparedOutfit = {
  items: OutfitItem[];
  prompt: string;
  promptHash: string;
  provider: ReturnType<typeof resolveProvider>;
};

type RenderRow = {
  status: "pending" | "ready" | "failed";
  image_key: string | null;
  prompt_hash: string;
  provider: string | null;
  model: string | null;
  elapsed_ms: number | null;
  error: string | null;
};

export type OutfitRenderState = {
  status: RenderRow["status"] | "missing";
  current: boolean;
  imageUrl: string | null;
  provider: string | null;
  model: string | null;
  elapsedMs: number | null;
  error: string | null;
  blocker: string | null;
};

async function identityFingerprint(): Promise<string> {
  const [face, body] = await Promise.all([readFile(FACE_SHEET_PATH), readFile(BODY_SHEET_PATH)]);
  const hash = createHash("sha256");
  hash.update(FACE_SHEET).update(face);
  hash.update(BODY_SHEET).update(body);
  return hash.digest("hex").slice(0, 12);
}

async function identityImages(): Promise<RenderImage[]> {
  try {
    const [face, body] = await Promise.all([
      readFile(FACE_SHEET_PATH),
      readFile(BODY_SHEET_PATH),
    ]);
    return [
      { mimeType: "image/jpeg", data: face, role: "identity", label: FACE_SHEET },
      { mimeType: "image/jpeg", data: body, role: "identity", label: BODY_SHEET },
    ];
  } catch (cause) {
    throw new RenderError("Identity sheets are missing. Run `npm run sheets` first.", "fitr", cause);
  }
}

async function prepareOutfit(
  supabase: SupabaseClient,
  outfitId: string,
): Promise<PreparedOutfit> {
  const [{ data: outfit, error: outfitError }, { data: slots, error: slotsError }] =
    await Promise.all([
      supabase.from("outfits").select("id").eq("id", outfitId).maybeSingle(),
      supabase
        .from("outfit_slots")
        .select(
          "item_id, wish_item_id, gap_spec, items:item_id (category, subcategory, brand, colors, pattern, material, image_cutout_key)",
        )
        .eq("outfit_id", outfitId),
    ]);

  if (outfitError) throw new RenderError(outfitError.message, "fitr", outfitError);
  if (!outfit) throw new RenderError("Outfit not found.", "fitr");
  if (slotsError) throw new RenderError(slotsError.message, "fitr", slotsError);

  const rows = slots ?? [];
  if (rows.some((slot) => !slot.item_id)) {
    throw new RenderError("Fill or remove every outfit gap before generating a render.", "fitr");
  }
  if (rows.length > MAX_GARMENTS) {
    throw new RenderError(
      `This provider accepts at most ${MAX_GARMENTS} garments in one render.`,
      "fitr",
    );
  }

  const items = rows
    .map((slot) => slot.items as unknown as OutfitItem | null)
    .filter((item): item is OutfitItem => Boolean(item));

  if (items.length === 0) {
    throw new RenderError("Add at least one wardrobe item before generating a render.", "fitr");
  }
  if (items.length !== rows.length) {
    throw new RenderError("One or more outfit garments could not be loaded.", "fitr");
  }
  if (items.some((item) => !item.image_cutout_key)) {
    throw new RenderError("Every garment needs a cutout before this outfit can be rendered.", "fitr");
  }

  const prompt = buildOutfitPrompt(items);
  const provider = resolveProvider();
  const promptHash = outfitPromptHash({
    prompt,
    provider: provider.name,
    model: provider.model,
    identityFingerprint: await identityFingerprint(),
    garmentKeys: items.map((item) => item.image_cutout_key),
  });

  return { items, prompt, promptHash, provider };
}

async function garmentImage(item: OutfitItem): Promise<RenderImage> {
  const response = await fetch(publicUrlFor(item.image_cutout_key));
  if (!response.ok) {
    throw new RenderError(
      `Cutout ${item.image_cutout_key} returned ${response.status} from R2.`,
      "fitr",
    );
  }

  return {
    mimeType: response.headers.get("content-type")?.split(";", 1)[0] ?? "image/png",
    data: Buffer.from(await response.arrayBuffer()),
    role: "garment",
    label: item.subcategory ?? item.category,
  };
}

function renderKey(userId: string, outfitId: string, promptHash: string, result: RenderResult) {
  const extension = result.mimeType === "image/png" ? "png" : "jpg";
  return `${userId}/renders/${outfitId}-${promptHash}.${extension}`;
}

/** Generates once for a new hash and otherwise returns the ready cached row. */
export async function renderOutfit(outfitId: string): Promise<void> {
  const user = await getUser();
  if (!user) throw new RenderError("Not signed in.", "fitr");

  const supabase = await createClient();
  const prepared = await prepareOutfit(supabase, outfitId);
  const { data: cached, error: cacheError } = await supabase
    .from("outfit_renders")
    .select("status, prompt_hash")
    .eq("outfit_id", outfitId)
    .maybeSingle();

  if (cacheError) throw new RenderError(cacheError.message, "fitr", cacheError);
  if (cached?.status === "ready" && cached.prompt_hash === prepared.promptHash) return;

  const { error: pendingError } = await supabase.from("outfit_renders").upsert(
    {
      outfit_id: outfitId,
      user_id: user.id,
      status: "pending",
      image_key: null,
      prompt_hash: prepared.promptHash,
      provider: prepared.provider.name,
      model: prepared.provider.model,
      elapsed_ms: null,
      error: null,
    },
    { onConflict: "outfit_id" },
  );
  if (pendingError) throw new RenderError(pendingError.message, "fitr", pendingError);

  try {
    const [identity, garments] = await Promise.all([
      identityImages(),
      Promise.all(prepared.items.map(garmentImage)),
    ]);
    const result = await prepared.provider.render({
      prompt: prepared.prompt,
      images: [...identity, ...garments],
    });
    const imageKey = renderKey(user.id, outfitId, prepared.promptHash, result);
    await putObject(imageKey, result.data, result.mimeType);

    const { error } = await supabase
      .from("outfit_renders")
      .update({
        status: "ready",
        image_key: imageKey,
        provider: result.provider,
        model: result.model,
        elapsed_ms: result.elapsedMs,
        error: null,
      })
      .eq("outfit_id", outfitId);
    if (error) throw new RenderError(error.message, "fitr", error);
  } catch (cause) {
    const failure =
      cause instanceof RenderError
        ? cause
        : new RenderError(cause instanceof Error ? cause.message : String(cause), "fitr", cause);
    await supabase
      .from("outfit_renders")
      .update({ status: "failed", image_key: null, elapsed_ms: null, error: failure.message })
      .eq("outfit_id", outfitId);
    throw failure;
  }
}

/** Read model state for the editor without downloading garments or calling a provider. */
export async function getOutfitRenderState(outfitId: string): Promise<OutfitRenderState> {
  const user = await getUser();
  if (!user) {
    return {
      status: "missing",
      current: false,
      imageUrl: null,
      provider: null,
      model: null,
      elapsedMs: null,
      error: null,
      blocker: "Not signed in.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("outfit_renders")
    .select("status, image_key, prompt_hash, provider, model, elapsed_ms, error")
    .eq("outfit_id", outfitId)
    .maybeSingle();
  if (error) {
    return {
      status: "missing",
      current: false,
      imageUrl: null,
      provider: null,
      model: null,
      elapsedMs: null,
      error: null,
      blocker: error.message,
    };
  }

  let prepared: PreparedOutfit;
  try {
    prepared = await prepareOutfit(supabase, outfitId);
  } catch (cause) {
    return {
      status: (data as RenderRow | null)?.status ?? "missing",
      current: false,
      imageUrl: null,
      provider: (data as RenderRow | null)?.provider ?? null,
      model: (data as RenderRow | null)?.model ?? null,
      elapsedMs: (data as RenderRow | null)?.elapsed_ms ?? null,
      error: (data as RenderRow | null)?.error ?? null,
      blocker: cause instanceof Error ? cause.message : String(cause),
    };
  }

  const row = data as RenderRow | null;
  const current = row?.prompt_hash === prepared.promptHash;
  return {
    status: row?.status ?? "missing",
    current,
    imageUrl: current && row?.status === "ready" && row.image_key ? publicUrlFor(row.image_key) : null,
    provider: row?.provider ?? null,
    model: row?.model ?? null,
    elapsedMs: row?.elapsed_ms ?? null,
    error: current ? row?.error ?? null : null,
    blocker: null,
  };
}
