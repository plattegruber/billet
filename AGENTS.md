# Working in Billet

Billet is a component library for software factory UIs. This file is the contract. If you are a coding agent,
follow it exactly; if a request conflicts with it, say so instead of improvising.

`llms.txt` lists every component with its full props. Read it before writing code that uses Billet.

## Stack

React 19 · TypeScript (strict) · Tailwind CSS v4 · React Aria Components for interactive behaviour.
No other runtime dependencies. Charts and isometric scenes are hand-written SVG: do not add a chart or 3D library.

## Layout

```
src/styles/billet.css      tokens, textures, keyframes: the only file with raw colour values
src/lib/                   cn, status vocabulary, formatters, iso projection maths
src/components/ui/         2D components       one component per file, kebab-case filename
src/components/charts/     charts
src/components/iso/        isometric parts
src/index.ts               re-exports everything
src/docs/                  the showcase app (not part of the library)
```

## Rules

1. **Tokens only.** Use the semantic utilities: `bg-paper bg-surface bg-sunk`, `text-ink text-ink-2 text-ink-3`,
   `border-line border-ink`, `signal info ok warn fail`, `series-1…4`. In SVG use `var(--color-*)`.
   Never write a hex value, `gray-500`, or an arbitrary colour in a component.
2. **One status vocabulary.** State is always a `Status`: `idle | queued | running | blocked | failed | done`
   (`src/lib/status.ts`). Do not invent `"success"`, `"error"`, `"pending"` or boolean flags like `isFailed`.
   Map your domain's states onto these six at the edge of your app.
3. **Colour is never the only signal.** Each status has a shape (`StatusGlyph`) and each tone can carry a texture.
   Pair colour with one of them.
4. **Textures mean things.** `tx-hatch` = in progress / provisional. `tx-cross` = scrap / rejected.
   `tx-dots` = waiting / capacity. `tx-belt` = work happening right now (animated). Do not use them as decoration.
5. **Motion means compute.** Animate only what is actively working (`STATUS_META[status].active`) or what just
   changed (a value ticking, a stamp landing, a row entering). No idle loops, no hover wiggles, no entrance
   choreography. Durations: 100–200 ms for feedback, up to 700 ms for data. Everything must still make sense with
   `prefers-reduced-motion`.
6. **Signal orange is rationed.** `signal` marks what is moving now, and the single primary action. One primary
   `Button` per view.
7. **Drawn, not floated.** 1px hairlines, 2px radius, hard offset shadows (`shadow-plate`). No blur shadows,
   gradients, glass or rounded-full pills.
8. **Type roles.** Chrome text uses the `label` utility. Anything numeric uses `num` (mono, tabular).
   Prose uses the default sans. Do not set font families directly.
9. **Class names are literal.** Write full Tailwind class strings and combine with `cn()`. No string-built class
   names (`bg-${tone}`); use the lookup tables in `status.ts` (`TONE_TEXT`, `TONE_VAR`).
10. **Accessibility.** Interactive components wrap React Aria Components. Charts and scenes take a required
    `label` and render a visually hidden data table where there is data to tabulate.

## Component conventions

- Named function exports, no default exports. Props interface is exported as `<Name>Props`.
- Every prop that is not self-evident has a one-line JSDoc comment: those comments are the documentation
  and they are extracted into `llms.txt`.
- Accept `className` and spread remaining DOM props onto the root element.
- Values arrive already formatted (`value="1,284"`, `age="4m 12s"`); ratios are `0–1`; durations are seconds.
- One prop shape per idea, everywhere: `status`, `tone`, `label`, `size`, `at`.

## Isometric kit

- World space: `+x` runs down-right, `+y` runs down-left, `+z` is up. Positions are `at={[x, y, z]}` in grid units.
- `IsoScene` depth-sorts its **direct children** by `at` and `size`. Do not wrap parts in fragments or `<g>`;
  use `IsoGroup` to move a set of parts together. Pass `depth` to override the order.
- Build new machines from `IsoBox` (per-face fills + `decals`) and `IsoPlane`. Call `useIso()` for the unit size.
  If the part has a footprint, declare `MyPart.isoFootprint = (props) => [w, d]` so sorting works.
- Labels (`IsoLabel`) are always flat and face the reader. Never put essential text on a skewed face.
- For a standard line, use `FactoryFloor` with data rather than placing parts by hand.

## Adding or changing a component

1. Write it in the right folder following the conventions above; export it from `src/index.ts`.
2. Add it to the docs page (`src/docs/app.tsx`).
3. Run `npm run typecheck && npm run registry` (regenerates `registry.json` and `llms.txt`).
4. Look at it in both themes (`npm run dev`, toggle "Night shift").
