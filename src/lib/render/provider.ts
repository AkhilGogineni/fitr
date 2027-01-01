/**
 * No `server-only` guard here, deliberately, and the reason is worth stating.
 *
 * `scripts/render-outfit.ts` imports this, and `server-only` resolves to a
 * module that throws outside a React Server Component — so the guard would make
 * the render path unreachable from the one place that can look at its output
 * without a browser and a login. That is the exact trade that produced a
 * renderer nobody had ever run.
 *
 * What actually keeps the key server-side is that it is `GEMINI_API_KEY`, not
 * `NEXT_PUBLIC_GEMINI_API_KEY`: Next only inlines the prefixed ones, so a client
 * bundle importing this would read `undefined` and throw at the first call
 * rather than ship a secret.
 */

import { geminiProvider } from "./gemini";
import { RenderError, type RenderProvider } from "./types";

/**
 * Which provider renders an outfit.
 *
 * One env var, because the finding that motivates the whole interface is that no
 * single model wins every garment category — dedicated try-on models hold fabric
 * and print better, instruction editors survive unusual poses and long-tail
 * items — and the thing worth optimising for is how cheaply the answer can
 * change. Gemini is the default only because FITR already has a key for it.
 */
const PROVIDERS: Record<string, () => RenderProvider> = {
  gemini: geminiProvider,
};

export function resolveProvider(name = process.env.RENDER_PROVIDER ?? "gemini"): RenderProvider {
  const make = PROVIDERS[name];
  if (!make) {
    throw new RenderError(
      `Unknown render provider "${name}". Known: ${Object.keys(PROVIDERS).join(", ")}`,
      name,
    );
  }
  return make();
}
