/**
 * Turning an outfit into words the image model will actually follow.
 *
 * Three findings from how these models fail shape everything here, and each one
 * is a line you would otherwise be tempted to delete as verbose.
 *
 * **Enumerate, or it invents.** Given a person and a pile of garments, an
 * instruction model will happily add a bag, a hat, or a pair of shoes nobody
 * asked for — and it "helpfully" restyles adjacent pieces, turning black
 * trousers into denim shorts because a denim jacket arrived. The fix is to name
 * every item, say what layer it is on, and then say explicitly that the list is
 * closed.
 *
 * **Name the print.** These models do not copy a reference image so much as
 * describe it to themselves and redraw it. A logo, a graphic or a stripe that is
 * not named in the words comes back approximated. Naming it is not redundant
 * with attaching the photo; it is the only channel that carries it reliably.
 *
 * **Say what must not move.** Identity drift is not the model being careless —
 * changing the clothes makes it re-evaluate the whole frame, and the face gets
 * recomputed along with everything else unless it is pinned in the prompt.
 *
 * The garment photos still do the real work. This is the part that stops the
 * model improvising around them.
 */

import { CATEGORY_LABELS, type Category } from "@/lib/garments";

/** What the prompt needs to know about one piece. A subset of `WardrobeItem`. */
export type PromptItem = {
  category: Category;
  subcategory: string | null;
  brand: string | null;
  colors: string[];
  pattern: string | null;
  material: string | null;
};

/**
 * Skin outward. The model is told this order explicitly, because "wearing a
 * jacket and a shirt" leaves which one is on top to chance, and it does get it
 * wrong — layering is the single most reported multi-garment failure.
 */
const LAYER_ORDER: Category[] = [
  "socks",
  "bottom",
  "top",
  "outerwear",
  "shoes",
  "accessory",
];

/** "a light-blue relaxed denim jean by Uniqlo", from whatever fields exist. */
export function describeItem(item: PromptItem): string {
  const noun =
    item.subcategory?.trim() ||
    CATEGORY_LABELS[item.category].toLowerCase();

  const words = [
    item.colors.filter(Boolean).slice(0, 2).join(" and "),
    // A pattern named "solid" is the absence of a pattern; saying it out loud
    // invites the model to draw a texture that is not there.
    item.pattern && !/^(solid|plain|none)$/i.test(item.pattern) ? item.pattern : null,
    item.material,
    noun,
  ].filter(Boolean);

  const described = words.join(" ");
  return item.brand ? `${described} by ${item.brand}` : described;
}

export type OutfitPromptOptions = {
  /** Free text from the user, e.g. "walking, looking at the camera". */
  pose?: string | null;
  /** Whether the cutout backgrounds should be removed from the result. */
  transparentBackground?: boolean;
};

/**
 * The full instruction.
 *
 * Written as prose rather than a bulleted spec because these models follow
 * sentences noticeably better than they follow lists, and read as an
 * *editorial photograph* rather than as a dressing instruction — the latter
 * phrasing trips safety classifiers on perfectly ordinary swimwear and fitted
 * clothing, with the same inputs and the same intended output.
 */
export function buildOutfitPrompt(
  items: PromptItem[],
  options: OutfitPromptOptions = {},
): string {
  const ordered = [...items].sort(
    (a, b) => LAYER_ORDER.indexOf(a.category) - LAYER_ORDER.indexOf(b.category),
  );

  const worn = ordered
    .map((item, index) => `${index + 1}. ${describeItem(item)}`)
    .join("\n");

  const graphics = ordered
    .filter((item) => item.pattern && !/^(solid|plain|none)$/i.test(item.pattern))
    .map((item) => `the ${item.pattern} on the ${item.subcategory ?? item.category}`);

  const pose = options.pose?.trim() || "standing naturally, facing the camera";

  // Paragraphs, assembled as a list of blocks and joined with blank lines.
  // Built this way rather than as one array of lines because the graphics
  // sentence is conditional, and the obvious `.filter(Boolean)` over lines
  // collapses every intentional blank line along with it — which is exactly
  // what it did the first time.
  const blocks: (string | null)[] = [
    "A full-body editorial fashion photograph of the person shown in the first two reference images.",

    "The first reference image is a sheet of photographs of their face; the second is a sheet of " +
      "full-body photographs of the same person. Keep their face, hair, skin tone, body proportions " +
      "and height exactly as those references show them. Do not slim, lengthen, or idealise the body.",

    "Every remaining reference image is one garment, photographed flat. Dress the person in all of " +
      "them, and in nothing else:",

    worn,

    "Layer them in that order, from the skin outward.",

    graphics.length
      ? `Reproduce ${graphics.join(", ")} exactly as the garment photograph shows it, ` +
        "including any text or logo."
      : null,

    "Do not add any garment, shoe, bag, hat, jewellery or accessory that is not in that list. " +
      "Do not restyle or recolour any of the listed garments — each one must match its own " +
      "photograph in colour, pattern, cut and length.",

    `The person is ${pose}, in even, neutral studio light. ` +
      (options.transparentBackground === false
        ? "Plain light grey seamless background."
        : "Plain solid black background, so the figure can be cut out cleanly."),
  ];

  return blocks.filter((block): block is string => block !== null).join("\n\n");
}
