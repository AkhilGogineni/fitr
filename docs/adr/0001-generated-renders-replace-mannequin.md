# 0001: Generated renders replace the mannequin

Date: 2026-09-03. Recorded here 2026-12-31 from `docs/DONE-BAR.md`.

> The generated render was removed by [0002](0002-no-gemini-for-outfits.md). The canvas
> and the retired mannequin still stand.

## Decision

The hand-built mannequin (geometry cut from a body, then a 2.5D cutout warp) is
retired. FITR draws an outfit two ways:

- **The canvas** composes the garments' own cutouts. It can be wrong about
  arrangement, never about what a garment looks like.
- **The generated render** (`src/lib/render/`) asks an image model to picture the
  wearer in them. It is only ever a likeness.

## Consequences

- A generated image is never presented as a photograph. Its provider and model
  are stored on `outfit_renders` and shown in the UI.
- A failed render stays failed. It never falls back to the canvas.
- Do not rebuild the mannequin.
