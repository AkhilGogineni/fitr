"use server";

import { refresh } from "next/cache";

import { renderOutfit } from "@/lib/render/render-outfit";

export type GenerateRenderResult = { ok: true } | { ok: false; error: string };

export async function generateOutfitRender(outfitId: string): Promise<GenerateRenderResult> {
  try {
    await renderOutfit(outfitId);
    refresh();
    return { ok: true };
  } catch (error) {
    refresh();
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
