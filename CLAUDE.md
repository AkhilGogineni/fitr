# FITR

A personal wardrobe and shopping app for one person. Garments become cutouts, cutouts
become outfits, and gaps in outfits become the shopping list.

## Commands

```bash
npm run dev                              # http://localhost:3000, needs .env.local (docs/SETUP.md)
npm run lint
npx next typegen && npx tsc --noEmit     # typegen first, or route types are missing
npm run build                            # needs no secrets
npm run styling                          # prints outfit-rule decisions, no database
```

There is no test suite. `npm run render` makes paid image-model calls, so say how many
before running it.

## Architecture

Next.js 16 App Router, React 19, Supabase, Cloudflare R2, Gemini, Vercel.

- `src/app/(app)/`: signed-in screens, with Server Actions in each `actions.ts`.
- `src/app/api/`: capture, import, tagging, uploads, push and the daily price cron.
- `src/lib/`: `intake/` (cutouts), `styling/` (outfit rules), `discovery/` (shopping),
  `render/` (generated images), `supabase/`.
- `supabase/migrations/`: SQL applied by hand. Row-level security scopes every query,
  so queries do not filter by `user_id`. `supabase/admin.ts` bypasses it.

Full map and known traps: `docs/ARCHITECTURE.md`. Decisions: `docs/adr/`. Failed
experiments: `docs/experiments/`.

## Off-limits

- Never commit or add to the code map: `experiments/`, `feasibility/`, `inputs/`,
  `renders/`, `replan_project/`, `identity-ref/`. They are local only and this repo is public.
- Never commit or print `.env.local`.
- `.scrap/` holds the retired mannequin. Do not rebuild it.

## Agent skills

### Issue tracker

GitHub Issues, through `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md`, created when first needed, plus `docs/adr/`.
See `docs/agents/domain.md`.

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

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
