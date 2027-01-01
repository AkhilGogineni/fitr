# Before writing code

Non-trivial work in this repo — a phase of `docs/archive/PLAN.md`, a new feature, a bug, a
migration, a tech choice — opens with the **dry-run interview**, not with edits:

1. `/graphify` against `graphify-out/` to ground in what already exists — for work
   that crosses subsystems. A change scoped to one directory does not need a 6MB
   graph read; `grep` and the file headers are cheaper and were, in practice, better.
2. `.claude/skills/dry-run-interview/SKILL.md` — the interview and the plan skeleton it
   produces. Invocable as `/dry-run-interview`; `/grill-me` runs the same thing.
3. `.claude/skills/dry-run-interview/DONE-BAR.md` — standing rules that bind every plan
   and every phase: look up versions and API shapes instead of recalling them; preserve
   garment colors and printed detail; never swap a failed image for a flat color or a
   plausible stand-in; never present a generated render as a photograph. Look at the
   output with the cheapest tool that shows it — `npm run render` and `/lab-render`
   need no login — before reaching for Playwright on the authenticated flow. A passing
   build is not a done phase.

Once there is a plan, execute it through `.claude/skills/build-loop/SKILL.md` —
manager briefs, workers build, testers verify independently. Nobody grades their
own homework; a green build is not evidence a feature works.

This takes precedence over the generic planning/brainstorming flow for build work here.
Skip it only for genuinely tiny edits, and say that you are skipping it.

@AGENTS.md
