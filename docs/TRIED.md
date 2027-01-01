# What has been tried

Read this before proposing or building anything for garment photos, try-on, mannequins,
outfit picking or shopping discovery. Do not repeat a closed approach unless its
"Try again only if" condition is now true.

Add a row whenever something is tried, including things that failed: the date, what was
run, the result with its numbers, and what would justify another try. This repo is public,
so leave out personal photos and measurements. Full reports, code and images are in the
local-only folder `~/Documents/fitr-lab`, under the path in each section.

Last updated 2027-01-01.

## Short version

- **Nothing tried so far shows real clothes on a body well enough to ship.** The outfit
  canvas, made from the real garment cutouts, is what works.
- **Layering is the unsolved part.** No approach has put a jacket over a shirt correctly.
- **There is a trade-off.** Generative try-on looks worn but changes the garment. Warping
  the real photo keeps every detail but looks flat.
- **One front photo does not show depth, the back or how loose a garment is.** Every 3D and
  cloth approach ran into this.

## Rules learned

- Keep a garment's real width. A plain layout looks better than one squeezed onto a body.
- Work with messy photos: bunched sleeves, floors, angles. "Retake the photo" is not a fix.
- Correcting only part of the fit can look worse than none. A tee with its length fixed but
  not its width looked like a crop top.
- Look at the picture. Passing checks and good numbers hid bad results several times, and
  independent testers found defects the builder's own report had missed.
- Outfits never use Gemini, and the budget is $0 ([ADR 0002](adr/0002-no-gemini-for-outfits.md)).

## Showing clothes on a person

| When | Approach | Result | Status | Try again only if |
|---|---|---|---|---|
| Aug 2026 | **3D mannequin**: garments cut from a baked body mesh (Anny) in Three.js | Worked as geometry, but was not convincing as the real garment | Retired | Never as it was. Do not rebuild it |
| Sep 2026 | **2.5D mannequin**: real cutouts warped onto a drawn figure using detected landmarks | Always looked close to fixable, and was not | Retired | Never as it was. Do not rebuild it |
| Sep 2026 | **Gemini image model** (`gemini-3.1-flash-image`) | One logged render of two garments took 13.7 s. Quality was never scored | Removed 2027-01-01 | Never. It is paid, and outfits do not use Gemini |
| Oct to Nov 2026 | **FASHN VTON 1.5** on the Mac, on the owner's own photo | Most convincing so far, and free. Changes garment details, cannot layer, about 7.5 minutes per garment | Stopped | It is used for a single garment in the background and detail loss is acceptable, or a new version has separate slots for layers |
| Nov 2026 | **Template warp v1 to v1.7**: real pixels warped onto a drawn mannequin by garment type | Good for long sleeves, mixed for jackets, no better than a plain paste for tees and shorts | Stopped at v1.7 | The v1.8 fixes below are wanted, or someone tests layering with it |

Retired mannequin: `retired-mannequin/`. Gemini: `RENDER-HANDOFF.md`, `renders/`.

### FASHN VTON 1.5 (`experiments/tryon/REPORT.md`)

The builder judged these results. No independent tester checked them.

- **Details:** it opened a closed zipper, turned a stand collar into a spread collar, lost
  snaps, and turned three buttons into two. Plain tees and jeans came out close to right.
- **Layering:** failed every time. It has one slot for tops, so adding a jacket replaced the
  shirt with an invented one.
- **Speed:** 451 to 477 s per garment, against a 30 s target.
- **All-black images on Mac:** caused by a position table that was corrupted when copied
  between CPU and GPU. Computing it on the GPU in float32 fixed it.
- **What helped:** cutting the garment out onto white first (otherwise it painted the wood
  floor as fabric), cropping the person closely, and pasting only the garment area back.
- **What did not help:** masked mode was worse.
- **Known bug:** a hard line at the ankles on jeans, because the crop stops above the toes.
- **Licence:** its human parser is for research and evaluation only, so it cannot ship.

### Template warp (`experiments/template/WRITEUP.md`)

Independent testers checked these versions.

- **Worked:** every output pixel is the garment's own or is labelled as filled. Store
  henleys and raglans looked good.
- **Did not work:** in v1.7, three of four store jackets were stretched 14 to 15% too long,
  and tees looked like crop tops. Photos with a model wearing the garment, and jeans, are
  not supported.
- **Measuring fit from store photos of a model:** shoulders could be measured in 10 of 11
  pairs and hem height in 9 of 11. Chest and hem width could be measured in **0 of 11**,
  because arms and hands cover the edges. Do not try to get width this way again.
- **Landmarks:** the DeepFashion2 models worked after being rebuilt in plain PyTorch, because
  `mmcv` would not install on the M1. Armpits are the weak point.
- **Not built (v1.8):** put tees back to v1.6, scale unmeasured jacket lengths with the
  garment, and fix one underarm slit.
- **Never tested:** layering and full outfits.

### Feasibility sprint, September 2026 (`feasibility/FEASIBILITY_REPORT.md`)

Nine small local tests from front photos only. None passed for a real garment.

| Lane | Approach | What happened | Try again only if |
|---|---|---|---|
| A | ChatGarment: photo to sewing pattern | Needs an NVIDIA GPU (FlashAttention, CUDA). Its author says it cannot make textures | An NVIDIA GPU is available **and** there is another source for textures |
| B | TripoSR: photo to 3D mesh | Never ran: a dependency and the weights were missing offline | The weights are available. First check that neck and cuffs are open, not a solid lump |
| C | OpenSew 2 garment templates in Blender | Ran on a sample. The jacket template has no zipper, stand collar, flap pockets or snaps | A custom pattern is drafted for each garment |
| D | 2D cutouts placed by hand, two rounds | Wrong sleeves and shoulders, old shirt still visible | Closed |
| E | Blender cloth simulation | Blender crashed in the sandbox before starting, so **cloth was never tested**. A simple stand-in looked like a tube | Blender runs outside the sandbox and real garment shapes exist |
| F | Photos on shallow 3D panels | Boxy from the front, collapses when turned | Closed |
| G | Body shape from front and side photos | Rough outline only (overlap 0.87 front, 0.83 side), measured over clothing | A body model is fitted instead of tracing |
| H | Cloth solver on the CPU | Layers moved each other, but the hem flared and 33.7% of points were too close | Real garment shapes exist first |
| I | Apple Vision cutouts and pose, then a warp | Cutouts looked clean. The warp misfit collar, sleeves and hem, and the old shirt showed | The old clothing is removed from the photo first |

Apple Vision and the Mac GPU can fail inside an agent sandbox but work in a normal
Terminal. Check there before calling something impossible.

## Background removal

Compared on five garments in November 2026 (`experiments/template/evidence/crop/CROP_REPORT.md`).

| Tool | Result | Time |
|---|---|---|
| **RMBG-1.4** (used in the app) | Clean on store photos. Leaves small bits of floor on messy photos, and deleted a white label on black shorts | 1.2 s |
| **BiRefNet** | Passed all five | 10 to 13 s on the Mac CPU |
| **U2-Net** | Failed all five: see-through sleeves and halos | Not recorded here |
| **Apple Vision** | Failed all five: halos and leftover floor | Not recorded here |
| **BiRefNet with PyMatting** | Worse than BiRefNet alone | Adds 0.9 s |

BiRefNet through CoreML did not start within 8 minutes. The write-up says RMBG-1.4 is
licensed for non-commercial use only, so check that before the app is ever sold.

## Picking outfits

| When | Approach | Result | Status |
|---|---|---|---|
| Aug 2026 to now | Styling rules score every outfit | Free, and works every day | **In use** |
| Aug 2026 to Jan 2027 | Gemini picks one of the top ten and writes the reason | Worked, with the rules as a fallback. Never measured against the rules | Removed 2027-01-01 |

## Shopping discovery

Gemini with Google Search finds products, then the app opens every link to check it. The
best recorded run verified 8 of 10 briefs (PR #1, November 2026). Still in use, but Google's
free tier no longer includes the search part (checked 2027-01-01).

| Tried | Result |
|---|---|
| Trusting the model's links and prices | It invents links. Every page must be opened, and the price read from the page |
| Asking for 6 products instead of 10 | No faster (still up to 94 s), and fewer survived |
| A 45 s time limit | About half of the runs in the app timed out. It is now 150 s |
| Changing browser headers to avoid blocks | Full headers helped slightly (18 of 22 pages, against 14 to 17). They do not fix rate limits |
| Fetching Shopify stores in parallel | Shopify limits by IP across all its stores: 49 of 79 drops in one run. Now one at a time, 750 ms apart |
| Shopify's `.json` and `.js` product pages | Rate limited in the same way, so not a way around it |
| Reading pages behind a bot wall (such as Abercrombie and Hollister) | Not possible from the server. The browser extension can read them |
| Brave Search and Google Custom Search | Rejected in the original plan: Brave ended its free tier and Google's is closed to new customers |
| Shopping APIs | Rejected: they are commission feeds, so results are not neutral |

## Looked at, never run

Check these again before relying on them.

| Idea | Why it was not run |
|---|---|
| **LVTON**, made for layering | No licence, and its 20B base model needs about 40 GB. The Mac has 32 GB |
| **GO-MLVTON**, multi-layer try-on | Found in a search, never checked |
| **Template warp output fed into FASHN** | Untested. Might keep zippers and collars right. About 8 minutes to try |
| **PatternGSL** | No code or weights found |
| **SewFormer** | Needs a photo of a worn garment, and Maya on Windows |
| **GarmentGPT** | Needs an NVIDIA GPU |
| **Modal** cloud GPUs | Needs a payment card. Estimated $3 to $7 for one test |
| **Kaggle** free GPUs | Notebook prepared, never run, because FASHN then worked on the Mac |
