-- What a generated render of an outfit is, and why it is a row rather than a column.
--
-- The canvas draws an outfit from the garments' own cutouts: those are the real
-- pixels of the real item, so the picture can be wrong about arrangement but
-- never about what the garment looks like. This table holds the other kind of
-- picture — an image model's impression of the wearer in them. Convincing, and
-- only ever a likeness.
--
-- `provider` and `model` are not telemetry. They are on the row because a
-- generated image must stay distinguishable from a photograph for as long as it
-- exists, and because these models are swapped often enough that "which one drew
-- this" is a question the UI asks. A render whose provenance is unknown should
-- read as stale, which is what a null here means.
--
-- One current render per outfit, enforced by the primary key. Renders are cached
-- forever rather than regenerated per view — an outfit is a composed, finite
-- thing, so this is one metered call when it is built, not one per page load.
-- `prompt_hash` is what makes that safe: change the garments, the prompt, or the
-- identity sheets, and the hash moves, and the cached image is known to be of
-- something else rather than silently served.

create type render_status as enum ('pending', 'ready', 'failed');

create table outfit_renders (
  outfit_id uuid primary key references outfits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,

  status render_status not null default 'pending',

  -- Null until status = 'ready'. R2 key, same convention as items.image_cutout_key.
  image_key text,

  -- Covers the garments, the prompt text, the provider/model, and the identity
  -- sheet fingerprint. Any of them moving invalidates the cache.
  prompt_hash text not null,

  provider text,
  model text,
  elapsed_ms integer,

  -- Kept, and shown. The standing rule is that a failed render is a visible,
  -- attributable state rather than a quiet fallback to something plausible.
  error text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table outfit_renders is
  'AI-generated images of the wearer in an outfit. A likeness, not a photograph — provider and model are stored so the UI can always say so. One row per outfit, cached on prompt_hash.';

comment on column outfit_renders.prompt_hash is
  'Hash of garment cutout keys + prompt text + provider/model + identity sheet fingerprint. A mismatch means the cached image is of a different outfit than the one now stored.';

create index outfit_renders_user_status_idx on outfit_renders (user_id, status);

alter table outfit_renders enable row level security;

-- Same shape as outfits_owner. The user_id is denormalised onto this row rather
-- than reached through outfits, so the policy is a column comparison instead of
-- a subquery on every read.
create policy outfit_renders_owner on outfit_renders
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on outfit_renders to authenticated;

create trigger outfit_renders_updated_at
  before update on outfit_renders
  for each row execute function set_updated_at();
