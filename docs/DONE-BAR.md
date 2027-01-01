# Standing done-bar for this repo

These are not per-task acceptance criteria. They are permanent rules for what must be true
of every plan and every phase. The global workflow decides the process: who builds, who
reviews and how much to test. Where the two disagree, the global workflow wins. A plan that cannot
satisfy them is not approval-ready; a phase that has not demonstrated them is not done.

Set by the human 2026-09-02, in the context of the 3D mannequin work but stated as
general build rules.

## Recon before edits

- Run `/graphify` against the existing graph in `graphify-out/` to ground in the current
  mannequin / garment-image / texture pipeline (or whatever subsystem the ask names)
  **before changing files**. Reading the graph is recon, not a question.
- Get exact installed versions of the framework surface you are about to touch — Next.js,
  React, React Three Fiber, Three.js, Supabase — from the lockfile, and their API shapes
  from Context7 (`mcp__plugin_context7_context7`). Never from memory: a version or API shape you did not look up this
  session is `[assumed]`, never `(verified)`.

## Rendering correctness (outfit imagery)

Updated 2027-01-01. The hand-built mannequin is retired to `.scrap/`, and the generated
try-on is removed ([ADR 0002](adr/0002-no-gemini-for-outfits.md)). The canvas is the only
way FITR draws an outfit.

**The canvas** composes the garments' own cutouts. Those are the real pixels of
the real item, so it can be wrong about arrangement but never about what the
garment looks like.

- **Preserve the garment's original colours and printed detail.** Any step that
  quantizes, recolours, averages or flattens a garment image is a design change
  requiring an explicit decision in the plan, not an implementation detail.
- **Never silently replace a failed image with a flat colour.** A cutout that
  fails to load is a visible, logged failure with a distinguishable state. A
  plausible-looking stand-in is the worst outcome, because it hides the break.
- **Try the cases that break it**: an outfit with no shoes and an item with no cutout.

## Verification (a build that compiles is not a done phase)

- **Use Playwright to test the authenticated flow**, not just an unauthenticated page
  load. The `playwright-cli` skill drives this.
- **Inspect the browser console and the network panel for failures** during that run.
  Console errors and failed requests are findings, and they block the phase.
- **Capture desktop and mobile screenshots before declaring completion**, and look at
  them. Rendering work is judged by looking.
- **Do not call the task complete merely because the build passes.** `tsc`, lint, and
  `next build` are necessary and not sufficient. Every completion claim names which checks
  actually ran, and which claims still rest on the human's side of the verification split
  (signed-in browser, Supabase SQL editor, real-device WebGPU).
