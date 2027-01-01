# 0002: No Gemini for outfits

Date: 2027-01-01. Replaces the generated-render half of
[0001](0001-generated-renders-replace-mannequin.md).

## Decision

Nothing that creates an outfit calls Google Gemini.

- **The daily pick** is the top-scoring outfit from the styling rules. Its reason is
  built from the rules that fired.
- **The generated try-on** is removed: the button, `src/lib/render/`, and the
  `npm run render` and `npm run sheets` scripts. The canvas is the only outfit picture.

Clothes tagging and shopping discovery still use Gemini.

## Consequences

- The `outfit_renders` table and existing images are kept, but nothing reads them.
- `suggestions.picked_by` is always `rules` from now on. Older rows may say `gemini`.
- The mannequin stays retired. Removing the render does not bring it back.
- A try-on from a free local model would be a new decision.
