# Setup

Roughly 15 minutes, all on free tiers. Nothing here needs a credit card.

You do these steps rather than Claude, because they involve creating accounts
and handling your own credentials.

---

## 1. Supabase — database and auth

1. Create a project at [supabase.com](https://supabase.com) (free tier, 2 projects allowed).
2. **Project Settings → API**: copy the **Project URL** and the **anon public** key
   into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. **Project Settings → API**: also copy the **service_role** key into
   `.env.local` as `SUPABASE_SERVICE_ROLE_KEY`. It bypasses RLS entirely, so it
   never gets a `NEXT_PUBLIC_` prefix and never goes near a Client Component.
   Exactly two routes use it, both because their callers have no session to act
   as: `/api/capture` (an iOS Shortcut with a bearer token) and
   `/api/cron/prices` (a scheduled job acting for nobody).
4. **SQL Editor → New query**: run every migration in `supabase/migrations` in
   filename order, `0001` through `0006`. Paste each file whole and run it.
   - `0002` adds the `needs_review` flag that intake sets and the review grid clears.
   - `0003` closes a grant that `0001` left open — see the isolation check at the
     foot of this file.
   - `0004` adds the daily suggestion log, the capture token, push subscriptions,
     and the columns discovery and the price watch need.
   - `0005` adds the back-view cutout key.
   - `0006` adds `silhouette_ratios`, the measured proportions that decide where a
     garment lands on the mannequin. The wardrobe page selects this column, so
     skipping this one breaks `/wardrobe` rather than degrading it. Existing items
     get theirs from `npm run backfill:silhouettes`.
5. **Authentication → Sign In / Providers → Email**: turn **Confirm email** *off*.

   Why: the free tier's built-in SMTP allows only a couple of emails per hour, so
   confirmation mail turns signing into your own app into a waiting game. Fine for a
   personal instance; turn it back on before anyone else uses this.

> The free tier pauses a project after 7 days with no requests. Once the Phase 6
> price cron is running it pings daily and this stops being a concern.

## 2. Cloudflare R2 — image storage

Free tier is 10GB with **zero egress fees**, versus Supabase Storage's 1GB. A
250-item wardrobe with originals plus cutouts runs 300–600MB, so this is the
difference between comfortable and cramped.

1. In the Cloudflare dashboard, go to **R2** and create a bucket named `fitr`.
   (R2 asks for a card to activate even on the free plan; it does not charge
   within free limits. If you'd rather not, see the fallback below.)
2. **R2 → Manage API Tokens → Create API Token**, with **Object Read & Write**
   scoped to the `fitr` bucket. Copy the Access Key ID and Secret Access Key.
3. Your **Account ID** is in the R2 sidebar → `R2_ACCOUNT_ID`.
4. **Bucket → Settings → Public access**: enable the `r2.dev` subdomain and copy
   that URL into `R2_PUBLIC_BASE_URL`.
5. **Bucket → Settings → CORS policy**: add the rule below.

   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:3000", "https://YOUR-APP.vercel.app"],
       "AllowedMethods": ["PUT", "GET"],
       "AllowedHeaders": ["content-type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

   Why it matters: photos go from the browser straight to R2 using a presigned
   URL, so the bytes never pass through the app server. Without this rule the
   browser blocks that request before it is sent, and the only symptom is a
   generic "Upload was blocked by the browser" on every item. Add your Vercel
   domain here too when you deploy.

**Fallback if you'd rather skip the card:** Supabase Storage works with the same
interface. Say so and I'll swap `src/lib/r2.ts` for a Supabase Storage adapter —
it's an afternoon, and the 1GB ceiling is survivable for the 30-item pilot.

## 3. Gemini — tagging and discovery

Not needed to boot; Phase 1 is the first phase that calls it.

Get a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) →
`GEMINI_API_KEY`.

`GEMINI_MODEL` is optional and defaults to `gemini-3.6-flash`. Google renames and
retires these regularly, and which ones a given key may call for free changes
independently of that — so if tagging reports that the model isn't available to
your key, set this variable rather than editing code. Everything else still
works without a key at all: items save untagged and you fill in the category in
the review grid.

The free tier covers tagging and the daily pick. As of 2027-01-01,
[Google's pricing](https://aistudio.google.com/docs/pricing) does not offer these two on
the free tier:

- **Product discovery** (Google Search grounding): needs a paid-tier key. The first 5,000
  searches a month are free, then $14 per 1,000. Model tokens are charged as well.
- **Generated outfit renders** (`gemini-3.1-flash-image`): about $0.07 per 1K image.

> Google's free tier reserves the right to use submitted data. That covers photos
> of your clothes. The budget is $0, so the plan is to stay on the free tier.

## 4. Run it

```bash
npm run dev
```

Open http://localhost:3000, create an account, and you should land on an empty
wardrobe. **Add pieces** takes you to intake.

The first visit to intake downloads the background-removal model — about 44MB,
cached by the browser afterwards. On a machine with WebGPU a garment takes about
a second to cut out; without it, the same work runs on the CPU and takes several.
The header says which one you got.

## 4b. Where you live, and what you'll spend

Two things the app has to be told rather than infer. Open **Settings** once
you're signed in:

- **Where you live** — type a place, or use the browser's location. Without it
  the daily suggestion still works, it just can't factor in the weather, and
  every temperature rule sits out. Stored to four decimal places, roughly a
  city block.
- **What you'll pay** — a ceiling per category. Discovery filters against these,
  so a coat ceiling and a t-shirt ceiling being different is the whole point.
  Sensible defaults are already in place; adjust and forget.

## 5. Deploy

Import the repo at [vercel.com](https://vercel.com) on the Hobby plan and paste the
same environment variables into **Project Settings → Environment Variables**.

Worth doing before Phase 3 — the daily "what do I wear today" screen is a phone
feature, and it wants a real URL. The share sheet, the browser extension and the
price cron all need one too.

## 6. The share sheet and the extension

Both are set up from [the section below](docs/CAPTURE.md), and both need a
capture token from **Settings → Capture token**. Ten minutes for the iOS
Shortcut, three for the extension.

The extension is worth doing even if the Shortcut isn't: it reads the *rendered*
page, which is the only thing that works on the large chains that build their
product pages in the browser.

## 7. The price cron

The daily price check runs from GitHub Actions rather than Vercel Cron — 2,000
free minutes a month against Hobby's two jobs, and it keeps the Supabase free
tier from pausing after seven idle days as a side effect.

1. Make a secret:

   ```bash
   openssl rand -base64 32
   ```

2. Set it as `CRON_SECRET` **in both places** — Vercel's environment variables
   and the repo's **Settings → Secrets and variables → Actions**. They have to
   match; the route compares them.
3. Add a second repository secret `APP_URL`, your deployed address
   (`https://your-app.vercel.app`, no trailing slash).
4. **Actions → Price watch → Run workflow** to try it without waiting a day.

Check it's wired up at any time:

```bash
curl https://YOUR-APP.vercel.app/api/cron/prices
# {"ok":true,"push":true,"message":"Ready. POST here with the cron secret to run a check."}
```

`ok: false` means `CRON_SECRET` isn't set on the deployment. `push: false` means
notifications aren't configured, which is fine — drops still land on `/watch`.

## 8. Push notifications (optional)

Skip this and nothing breaks. Every price drop appears on `/watch` either way;
this only adds the interruption.

```bash
npx web-push generate-vapid-keys
```

Put the pair in the environment as `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and
`VAPID_PRIVATE_KEY`, plus `VAPID_SUBJECT=mailto:you@example.com` — a contact
address the push services use if your notifications start misbehaving. The
public key is public by necessity: the browser needs it to subscribe.

Then **Settings → Price alerts → Enable notifications**.

> **On iPhone there's one more step and it isn't optional.** Safari won't
> deliver a push to a website. Open fitr in Safari → **Share → Add to Home
> Screen**, open it *from that icon*, and enable notifications there. From
> Safari itself the button never appears, because the Push API isn't present —
> Settings says so when it detects an iPhone.

Rotating the VAPID keys invalidates every existing subscription, and each device
has to be re-enabled. Generate them once.

---

## Verifying data isolation

The whole multi-user-later story rests on RLS actually working, so prove it rather
than assume it. Create a second account, sign in as them, and confirm the wardrobe
is empty even after the first account has items in it.

Then, in the Supabase SQL editor:

```sql
-- Expected after 0003: "permission denied for table items".
-- Before 0003 this returns 0 instead — which is what prompted that migration.
set role anon;
select count(*) from items;
reset role;
```

That `0` was worth chasing down. No rows were ever exposed: every policy is
`to authenticated`, so an anon caller matches none of them and RLS returns
nothing. But `0001` only *granted* to `authenticated` and never *revoked* from
`anon`, and Postgres hands out a default SELECT grant regardless — so the count
succeeded and returned zero rows rather than being refused outright. One lock was
doing the work of two. `0003` revokes it, including for tables added later.

Two separate mechanisms are at work and both matter:

- **Grants** decide whether a role may touch a table at all.
- **RLS** decides which rows it sees once it may.

The grant layer earns its place by failing closed on its own: if a later
migration adds a table and forgets a policy, the missing grant still refuses.

Supabase changed the default here in May 2026 — new projects no longer expose
tables to the API automatically. The migration issues the grants explicitly, so
if you ever add a table by hand and get a mysterious permissions error, a missing
`grant` is the first thing to check.

---

## Capturing things — the share sheet and the extension

*Was the section below. Folded in here because it is setup: it is the last two accounts-and-credentials steps, and it was the only chapter of this document living in its own file.*

Two clients feed `/api/capture`, and they both work the same way: a `fitr_…`
token in an `Authorization` header, a small JSON body, one request. Set either
up in a few minutes; set both up and you can save something from anywhere.

Everything below needs your capture token first.

## 0. Get your token

Open **Settings** in fitr → **Capture token** → **Create a token**. Copy it.

It looks like `fitr_a9F3kQ…`. It can do exactly one thing — add a row to your
inbox — and **Regenerate** revokes the old one the moment you press it. If you
ever paste it somewhere public, regenerate and carry on; nothing else in the
app is reachable with it.

Check it works:

```bash
curl -H "Authorization: Bearer fitr_YOUR_TOKEN" https://YOUR-APP.vercel.app/api/capture
# {"ok":true,"message":"Token is good. Captures will land in your inbox."}
```

That `GET` exists precisely so this step can be checked before you go and build
a Shortcut around it.

---

## 1. The iOS Shortcut — sharing from TikTok, Instagram, Safari

The target is: see a fit you like, tap Share, tap fitr, get back to scrolling.
Under five seconds, which means no prompts and no confirmation screens.

### Build it

Open **Shortcuts** → **+** → name it **fitr**.

1. **Set up the share sheet.** Tap the ⓘ (or the shortcut's name → Details):
   - Turn on **Show in Share Sheet**
   - **Share Sheet Types**: turn everything off except **URLs** and **Text**
     — leaving images on makes it appear for photos it can't handle.

2. **Add: Text**
   Set the content to exactly this, with your real values substituted:

   ```json
   {"sourceUrl": "SHORTCUT_INPUT", "source": "other"}
   ```

   Then select the words `SHORTCUT_INPUT` inside the quotes, delete them, and
   insert the **Shortcut Input** variable in their place. The quotes must stay.

3. **Add: Get Contents of URL**
   - URL: `https://YOUR-APP.vercel.app/api/capture`
   - Expand **Show More**:
     - **Method**: `POST`
     - **Headers**: add `Authorization` → `Bearer fitr_YOUR_TOKEN`
       (the word `Bearer`, a space, then the token)
     - **Request Body**: `File`
     - Then pick the **Text** variable from step 2 as the body.

   `File` rather than `JSON` is the fiddly bit. The `JSON` body builder makes
   you construct the object field by field in the UI, and it will happily send
   your URL as a nested dictionary that the endpoint can't read. Handing it the
   text you already built is simpler and does what it looks like it does.

4. Optionally **Add: Show Notification** with the result, while you're testing.
   Delete it once it works — a share that says nothing is a share you'll keep
   using.

### Use it

In TikTok: **Share → More → fitr**. In Safari: **Share → fitr**. It lands in
your inbox with whatever the page said about itself.

### When it doesn't work

The endpoint returns readable JSON for every failure, so add a temporary
**Show Notification** step showing the response and it will tell you which:

| What it says | What to do |
|---|---|
| `Bad or missing capture token` | The header is wrong. It's `Authorization`, and the value starts with `Bearer ` including the space. |
| `Expected a JSON body` | The Request Body is set to `JSON` or `Form`. Set it to `File` and pass the Text variable. |
| `Send at least a link, an image, or a note` | The Shortcut Input variable didn't get inserted — the body is the literal text, not your URL. |
| Nothing at all, spins forever | Check the URL. It ends in `/api/capture` with no trailing slash. |

**On TikTok specifically:** a shared TikTok URL carries almost no metadata a
server can read, so the capture will usually be a bare link with no picture.
That's expected and it's fine — the link is what you wanted. Discovery works
from what you type on the want, not from the video.

---

## 2. The browser extension — saving from a laptop

This one earns its keep on the pages `/api/import/url` can't read. Uniqlo, Zara,
the big chains: they build the product page in the browser, so a server fetch
sees an empty shell. The extension runs *inside* the rendered page and can read
what you're looking at — and it fetches the product image from there too, with
the page's own referrer, so CDNs that refuse a bare server request hand it over.

### Install it

Chrome, Edge, Brave, or Arc:

1. Go to `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. **Load unpacked** → select the `extension/` folder in this repo
4. Pin it to the toolbar

It's unpacked because it's yours. Putting it on the Web Store would mean a
developer account, a review queue, and a privacy policy, for a one-user tool.
The cost is that Chrome will nag about developer mode occasionally.

### Set it up

Right-click the extension icon → **Options**, and fill in:

- **Your fitr address** — `https://YOUR-APP.vercel.app`
- **Capture token** — the same `fitr_…` token

Press **Save and test**. Chrome will ask permission to access that address —
this must be accepted, and it's asked for at that moment rather than at install
because the extension has no idea where your fitr lives until you tell it. The
button then makes a real request with your token and reports what came back, so
a wrong token is wrong here rather than three days from now on a product page.

### Use it

- **Click the icon** → shows the page, takes an optional note, saves.
- **Right-click anywhere** → *Save to fitr*. Right-clicking a specific image
  captures that image; selecting text first attaches it as a note.

### What it can't do

Chrome blocks extensions on `chrome://` pages, the Web Store, and other
extensions' pages. You'll get "Couldn't read this page", which is Chrome's rule
rather than a bug worth reporting.

---

## 3. Price alerts on your phone (optional)

Notifications are opt-in and nothing depends on them — every price drop appears
on `/watch` regardless. Set them up if you want to be interrupted.

**On a laptop:** Settings → Price alerts → **Enable notifications**. Done.

**On an iPhone, there's an extra step, and it's not optional.** Safari will not
deliver a push to a website. The page has to be installed to the home screen
first:

1. Open fitr in Safari
2. **Share → Add to Home Screen**
3. Open fitr **from the home screen icon**, not from Safari
4. Settings → Price alerts → **Enable notifications**

Doing this from Safari instead of the installed app produces no button and no
error, because the Push API simply isn't there. Settings says so when it detects
an iPhone, which is the only reason that particular message exists.

If Price alerts says *"Not set up on the server"*, the VAPID keys are missing
from the deployment — see the push section of [`SETUP.md`](../SETUP.md).

---

## The endpoint itself

For anything else you want to wire up — a Raycast script, an Apple Watch
complication, a cron that saves a daily drop:

```
POST /api/capture
Authorization: Bearer fitr_…
Content-Type: application/json

{
  "sourceUrl":   "https://…",     // optional
  "source":      "tiktok" | "instagram" | "web" | "photo" | "other",
  "title":       "…",             // optional; read from the page if absent
  "note":        "…",             // optional
  "imageBase64": "…",             // optional, no data: prefix, under ~6MB
  "contentType": "image/jpeg"     // required if imageBase64 is present
}
```

At least one of `sourceUrl`, `imageBase64`, or `note` must be present. Given a
URL and nothing else, the server reads the page for a title, brand, price and
image before saving — best-effort, on a six-second budget, and a page it can't
read costs you nothing but the metadata.

Answers `201` with `{ok: true, captureId, title, imageUrl}`, or a `4xx`/`5xx`
with `{ok: false, error}` in plain words.

