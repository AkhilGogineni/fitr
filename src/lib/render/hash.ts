import { createHash } from "node:crypto";

export function outfitPromptHash(input: {
  prompt: string;
  provider: string;
  model: string;
  identityFingerprint: string;
  garmentKeys: string[];
}): string {
  const canonical = JSON.stringify({
    prompt: input.prompt,
    provider: input.provider,
    model: input.model,
    identityFingerprint: input.identityFingerprint,
    garmentKeys: [...input.garmentKeys].sort(),
  });

  return createHash("sha256")
    .update(canonical)
    .digest("hex")
    .slice(0, 16);
}
