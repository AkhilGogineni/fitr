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

import { GoogleGenAI } from "@google/genai";

import { RenderError, type RenderProvider, type RenderRequest, type RenderResult } from "./types";

/**
 * Gemini's image model, through the interactions API.
 *
 * Two things about this API are worth stating because they are not what the
 * older `generateContent` shape led you to expect, and both were read off the
 * installed SDK's types rather than recalled:
 *
 * **`interactions.create`, not `models.generateContent`.** Input is a flat array
 * of `{type: "text"}` and `{type: "image"}` blocks, and the image bytes go in
 * `data` as base64 with a `mime_type` beside them. The generated image comes
 * back on `output_image`, also base64.
 *
 * **`response_format` decides the shape of the output**, including aspect ratio
 * and size, rather than a `responseModalities` config. Its `mime_type` accepts
 * only `image/jpeg`, so a transparent background is not available from the model
 * — which is why the prompt asks for solid black and the cut-out happens
 * afterwards.
 *
 * Reference images are limited *by role*: roughly four of a character and ten of
 * objects. That maps onto this exactly — two identity sheets (which is why they
 * are sheets rather than nine separate photos) and up to ten garments. The
 * ordering matters too: identity first, because the prompt refers to "the first
 * two reference images."
 */

const DEFAULT_MODEL = "gemini-3.1-flash-image";

/** Per-role reference-image ceilings. Exceeded, the request is refused locally. */
const MAX_IDENTITY_IMAGES = 4;
const MAX_GARMENT_IMAGES = 10;

export function geminiProvider(): RenderProvider {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new RenderError("GEMINI_API_KEY is not set", "gemini");
  }

  const model = process.env.GEMINI_IMAGE_MODEL ?? DEFAULT_MODEL;
  const ai = new GoogleGenAI({ apiKey });

  return {
    name: "gemini",
    model,

    async render(request: RenderRequest): Promise<RenderResult> {
      const identity = request.images.filter((image) => image.role === "identity");
      const garments = request.images.filter((image) => image.role === "garment");

      if (identity.length === 0) {
        throw new RenderError(
          "No identity reference images. Run `npm run sheets` first.",
          "gemini",
        );
      }
      if (identity.length > MAX_IDENTITY_IMAGES) {
        throw new RenderError(
          `${identity.length} identity images, limit is ${MAX_IDENTITY_IMAGES}. ` +
            "Compose them into sheets rather than sending them separately.",
          "gemini",
        );
      }
      if (garments.length > MAX_GARMENT_IMAGES) {
        throw new RenderError(
          `${garments.length} garments (${garments.map((g) => g.label).join(", ")}), ` +
            `limit is ${MAX_GARMENT_IMAGES}.`,
          "gemini",
        );
      }

      // Identity first: the prompt names "the first two reference images", so
      // this order is load-bearing rather than tidy.
      const ordered = [...identity, ...garments];

      const started = Date.now();
      let interaction;
      try {
        interaction = await ai.interactions.create(
          {
            model,
            input: [
              { type: "text" as const, text: request.prompt },
              ...ordered.map((image) => ({
                type: "image" as const,
                mime_type: image.mimeType,
                data: image.data.toString("base64"),
              })),
            ],
            response_format: {
              type: "image" as const,
              aspect_ratio: request.aspectRatio ?? "3:4",
              image_size: "2K" as const,
            },
          },
          // One render is metered as one attempt, so transient failures must surface for review.
          { maxRetries: 0 },
        );
      } catch (cause) {
        throw new RenderError(
          `Gemini refused the request: ${cause instanceof Error ? cause.message : String(cause)}`,
          "gemini",
          cause,
        );
      }

      const elapsedMs = Date.now() - started;

      // A response with no image is the safety filter far more often than it is
      // a bug, and it comes back as a *successful* call with text instead of
      // pixels. Said out loud, with whatever the model wrote, because a silent
      // null here is indistinguishable from a render nobody asked for.
      const output = "output_image" in interaction ? interaction.output_image : undefined;
      if (!output?.data) {
        const said =
          "output_text" in interaction && typeof interaction.output_text === "string"
            ? interaction.output_text.slice(0, 300)
            : "(no text either)";
        throw new RenderError(
          `Gemini returned no image after ${elapsedMs}ms. It said: ${said}`,
          "gemini",
        );
      }

      return {
        mimeType: output.mime_type ?? "image/jpeg",
        data: Buffer.from(output.data, "base64"),
        provider: "gemini",
        model,
        elapsedMs,
      };
    },
  };
}
