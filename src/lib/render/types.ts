/**
 * The vocabulary of the generated renderer.
 *
 * FITR draws an outfit two ways and they answer different questions. The canvas
 * composes the garments' own cutouts — instant, free, offline, and *true*: those
 * are the exact pixels of the exact item, so it can be wrong about arrangement
 * but never about what the garment looks like. This path asks an image model to
 * imagine the wearer in them, which is the opposite bargain: convincing, and
 * only ever a likeness.
 *
 * Everything here keeps that distinction visible. A render is a `RenderResult`
 * with a provider and a model on it, never an anonymous image, because a
 * generated picture that cannot be told apart from a photograph of the garment
 * is exactly the failure the repo's standing rules are written against.
 */

/** One image handed to a provider, already decoded. */
export type RenderImage = {
  /** `image/png`, `image/jpeg`, `image/webp`. */
  mimeType: string;
  data: Buffer;
  /**
   * What this image is *for*, which providers treat differently: identity
   * references anchor who the person is, garments are the objects to be worn.
   * Gemini's limits are per-role — see `gemini.ts`.
   */
  role: "identity" | "garment";
  /** For error messages and prompt enumeration. Never sent as pixels. */
  label: string;
};

export type RenderRequest = {
  prompt: string;
  images: RenderImage[];
  /** Portrait, because a standing figure is taller than it is wide. */
  aspectRatio?: string;
};

export type RenderResult = {
  mimeType: string;
  data: Buffer;
  /** Which provider and model made this. Stored, and shown in the UI. */
  provider: string;
  model: string;
  /** Wall time for the call, milliseconds. Worth watching; it drifts. */
  elapsedMs: number;
};

/**
 * A provider is a function from images and words to one image.
 *
 * Deliberately this narrow. The research on this space is unanimous that no
 * single model wins every category — dedicated try-on models hold garment
 * texture better, instruction editors handle the long tail and unusual poses —
 * so the thing that must stay cheap is *swapping*, and the way to keep it cheap
 * is to give the interface nothing provider-shaped in it.
 */
export type RenderProvider = {
  name: string;
  model: string;
  /** Throws `RenderError` on failure. Never returns a placeholder. */
  render(request: RenderRequest): Promise<RenderResult>;
};

/**
 * A render that did not happen.
 *
 * Thrown rather than swallowed, and it carries the provider so a failure is
 * attributable. The standing rule this serves: a failed image is a visible,
 * logged, distinguishable state, never a plausible-looking stand-in. A render
 * that quietly falls back to the flat-lay canvas would be indistinguishable
 * from a render that was never requested.
 */
export class RenderError extends Error {
  constructor(
    message: string,
    readonly provider: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "RenderError";
  }
}
