# fitr

Your wardrobe, and what belongs in it next.

A personal wardrobe and shopping app, built and used by one person. Two halves
that feed each other:

**The wardrobe.** Garments come in from a product URL or a photo, get their
background removed in the browser, and get tagged automatically. You compose
them into outfits on a canvas — and an outfit is allowed to contain *gaps*:
slots describing a piece you don't own yet.

**The shopping.** Saved inspiration becomes a want. Grounded search finds real,
buyable pieces for it. A closet check says whether the piece would actually work
with what you already own, and is willing to say no. Watched prices are checked
daily.

The hinge between them is `outfit_slots`: one row holds an owned item, a
wishlist item, or a gap spec. So composing outfits *generates* the shopping list
as a byproduct, and discovery is always checked against what you actually have.
No affiliate feed, no commission incentive — every discovered URL is verified
real before it's shown.

The thing it has to get right is the 7am test: standing in front of a wardrobe,
the daily suggestion has to answer instantly, with no decision beyond yes or no.

## Running it

```bash
npm install
npm run dev          # http://localhost:3000
```

You'll need accounts and keys first — Supabase, Cloudflare R2, a Gemini key.
About fifteen minutes, all on free tiers, none of it needing a credit card:
**[`docs/SETUP.md`](docs/SETUP.md)**.

## Where things are

| | |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | The map of the codebase, and why it's shaped this way. Start here. |
| [`docs/SETUP.md`](docs/SETUP.md) | Accounts, keys, the iOS Shortcut and the browser extension. |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | What's next — visual search, learned styling, opening it up. |
| [`docs/adr/`](docs/adr/) | Decisions, including why generated renders replaced the mannequin. |
| [`docs/DONE-BAR.md`](docs/DONE-BAR.md) | What must be true before work here counts as done. |
| [`docs/archive/PLAN.md`](docs/archive/PLAN.md) | The original four-week plan. History — every phase in it shipped. |
| [`DESIGN.md`](DESIGN.md) · [`PRODUCT.md`](PRODUCT.md) | The visual system and the product definition. |
| [`CLAUDE.md`](CLAUDE.md) | How coding agents are expected to work in this repo. |

## Stack

Next.js 16 (App Router) · React 19 · Supabase (Postgres + RLS, one policy per
table, so queries never filter by `user_id` themselves) · Cloudflare R2 for
images · Gemini for tagging · Vercel. Background removal and garment measurement
run **in the browser** via WebGPU with a WASM fallback, so cutouts never leave
the device to be made.

Single-account today. Multi-user is a config change rather than a rewrite,
because RLS has scoped every query from the first migration.
