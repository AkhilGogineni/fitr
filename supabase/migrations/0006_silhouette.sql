-- Phase 0 of the 3D try-on: give a cutout a sense of its own proportions.
--
-- A cutout has never carried anything but a bounding box, so every attempt to
-- put a garment on a body has had to guess where its collar, shoulders and hem
-- are. The first mannequin guessed with one fixed box per category, which is
-- why a cropped tee and a long coat rendered at the same length.
--
-- What lands here are ratios, not pixels — height over shoulder width, hem over
-- shoulder width, and so on — because a ratio survives crop, resolution and how
-- far back someone stood, while a pixel measurement quietly encodes all three
-- as if they were facts about the garment.
--
-- Nullable, and it stays nullable. Every item written before today has none,
-- the backfill can only reach items whose cutout still decodes, and a folded
-- flat-lay is unmeasurable in principle rather than in practice. Readers fall
-- back to the category default; see `zoneFor` in lib/garment-shell/placement.ts.

alter table items
  add column silhouette_ratios jsonb;

comment on column items.silhouette_ratios is
  'Garment proportions measured from the cutout alpha, normalised against its own shoulder/waistband width. Carries a confidence; below 0.5 readers ignore it. Null for items measured before this column existed.';

-- No index. This is read one row at a time alongside the rest of an item and is
-- never a filter or a sort key.

-- No new grant is needed. Grants are per-table, not per-column, and `items` was
-- already granted to `authenticated` in 0001 — a new column inherits that.
