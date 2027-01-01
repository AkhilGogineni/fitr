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

There is no test suite.

## Architecture

Next.js 16 App Router, React 19, Supabase, Cloudflare R2, Gemini, Vercel.

- `src/app/(app)/`: signed-in screens, with Server Actions in each `actions.ts`.
- `src/app/api/`: capture, import, tagging, uploads, push and the daily price cron.
- `src/lib/`: `intake/` (cutouts), `styling/` (outfit rules), `discovery/` (shopping),
  `supabase/`.
- `supabase/migrations/`: SQL applied by hand. Row-level security scopes every query,
  so queries do not filter by `user_id`. `supabase/admin.ts` bypasses it.

Full map and known traps: `docs/ARCHITECTURE.md`. Decisions: `docs/adr/`.

## Off-limits

- Experiments, personal photos, model files and reports go in `~/Documents/fitr-lab`, never
  here. This repo is public.
- Never commit or print `.env.local`.
- The mannequin is retired. Do not rebuild it.

## Agent skills

### Issue tracker

GitHub Issues, through `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md`, created when first needed, plus `docs/adr/`.
See `docs/agents/domain.md`.

## Before writing code

Follow the global workflow in `~/.claude/rules/workflow.md`: pstack for code work, and the
`idea` skill for a feature, product or unsolved problem. Nothing in this repo overrides it.

`docs/TRIED.md` lists everything already tried and why it stopped. Read it before proposing
an approach, and add a row after trying one, even if it failed.

`docs/DONE-BAR.md` adds what must be true of FITR's results, such as preserved garment
colors. Read it before planning or reviewing.

Outfits never use Gemini (`docs/adr/0002-no-gemini-for-outfits.md`). Only clothes tagging
and shopping discovery do.

@AGENTS.md

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
