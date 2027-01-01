# Standing done-bar for this repo

These are not per-task acceptance criteria. They are permanent rules that bind every plan
the dry-run interview produces and every phase executed from one. A plan that cannot
satisfy them is not approval-ready; a phase that has not demonstrated them is not done.

Set by the human 2026-09-02, in the context of the 3D mannequin work but stated as
general build rules.

## Recon before edits

- Run `/graphify` against the existing graph in `graphify-out/` to ground in the current
  mannequin / garment-image / texture pipeline (or whatever subsystem the ask names)
  **before changing files**. Reading the graph is recon, not a question — see the
  look-or-ask discipline.
- Get exact installed versions of the framework surface you are about to touch — Next.js,
  React, React Three Fiber, Three.js, Supabase — from the lockfile, and their API shapes
  from Context7 (`mcp__plugin_context7_context7`). Never from memory. This is the
  Evidence-discipline rule made concrete: a version or API shape you did not look up this
  session is `[assumed]`, never `(verified)`.

## Rendering correctness (mannequin / garment work)

- **Preserve the garment's original colors and printed details.** Any step that
  quantizes, recolors, averages, or flattens a garment image is a design change requiring
  an explicit decision in the plan, not an implementation detail.
- **Never silently replace a failed texture with a flat color.** A texture that fails to
  load, decode, or upload is a visible, logged failure with a distinguishable state — the
  default posture is fail loudly. A flat-color stand-in that looks plausible is the worst
  outcome, because it hides the break.
- **Support the specified garment categories and clearly fall back to 2D for unsupported
  ones.** The supported-category list is explicit in the plan. Anything outside it renders
  the 2D path and says so in the UI — no partial or guessed 3D.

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
