# Billet

A UI library for engineers building software development factories: agent fleets, pipelines, work queues and
the control rooms around them.

- **2D components** — buttons, status lamps, pipelines, agent cards, work-order lists, log streams, meters, stamps.
- **Charts** — trend, sparkline, yield gauge, run tape, flow ribbon, cycle strip, load matrix. Hand-written SVG.
- **Project views** — a kanban board with WIP limits, a schedule timeline and a task dependency graph.
- **Isometric kit** — line-drawn parts on a shared grid: stations, conveyors, crates, stacks, agents, rovers that
  drive a route, a gantry crane, buildings (hall, tank, tower), beacons, labels and pipes. Plus `FactoryFloor`,
  which draws a whole line from data.

## One core, thin shells

All drawing, geometry, logic, class recipes and prop types live in `src/core`, which is plain TypeScript with no
framework. `src/react` and `src/svelte` are thin shells that render what the core returns. The same component
names and props work in both, and the core can also emit an HTML/SVG string for servers or pages with no framework.

| Layer                   | What it is                                                    |
| ----------------------- | ------------------------------------------------------------- |
| `src/styles/billet.css` | Tokens, textures, motion. Tailwind v4. Light and dark themes. |
| `src/core`              | Framework-free. Depends only on `clsx` and `tailwind-merge`.  |
| `src/react`             | React 19. React Aria Components for tabs and tooltip.         |
| `src/svelte`            | Svelte 5 (runes). No extra dependencies.                      |

## Run the docs

```sh
npm install
npm run dev        # React showcase at /, Svelte showcase at /svelte.html, both on a simulated live line
npm run build      # typecheck (tsc + svelte-check) and production build
npm run check      # types, design-rule checker, unit, DOM and mounted-shell tests, formatting
npm run a11y       # axe-core in a real browser over every page, light and dark
npm run registry:consumer  # installs a few registry items into an empty folder and compiles them there
```

`/factory.html` is **The Shed**, a demo of a personal software factory: one engineer's agents spec, build and
test changes to their side projects and wait for them to review. It is entirely simulated (`src/factory/sim.ts`),
but it answers: approve or send back a pull request, ask the foreman for something, change the policies.
`/setups.html` puts the chat with the foreman first: five setups (`src/setups/`) showing how different engineers
might talk to the same crew. Pocket is a phone chat, Terminal is slash commands in a tmux pane, Studio is chat
beside a live canvas, Crew is one thread that fans out to sub-agents, and Digest is a morning letter of decisions.
Each page drives a real Billet chat store from a canned script (`src/setups/engine.ts`).
`.github/workflows/pages.yml` publishes the setups to GitHub Pages as the front page, with The Shed at
`factory.html` and the docs at `docs.html`.

CI (`.github/workflows/ci.yml`) runs all of the above and fails if the generated registry or `llms.txt` is stale.

## Use it

Billet is source you own, not a package you pin. Install it with the [shadcn CLI](https://ui.shadcn.com/docs/cli),
one component at a time or all at once. Add the registry to your `components.json`:

```json
{
  "registries": {
    "@billet": "https://raw.githubusercontent.com/plattegruber/billet/main/r/{name}.json"
  }
}
```

```sh
npx shadcn@latest add @billet/react-board      # one component, plus the core files and theme it needs
npx shadcn@latest add @billet/svelte-timeline  # the same for Svelte
npx shadcn@latest add @billet/react            # everything for React (or @billet/svelte)
```

Items are named `react-<component>`, `svelte-<component>` and `core-<part>`; `registry.json` lists them all.
Files land in `billet/` inside your source folder and keep their layout (`billet/core`, `billet/react`,
`billet/svelte`, `billet/styles`). They import each other with relative paths, so you can move the folder.
Then import `billet/styles/billet.css` once, and edit anything: restyle a token in the CSS, or open a
component's core file and change its markup.

The examples below use this repo's own paths (`@/core`, `@/react`); in your project they are
`@/billet/core/...` and `@/billet/react/...`, or the `index.ts` barrels if you installed everything.

React:

```tsx
import "@/styles/billet.css";
import { isoFloor, isoStation, isoConveyor } from "@/core";
import { FactoryFloor, IsoScene, Panel, StatusLamp } from "@/react";

<Panel title="Line 1" actions={<StatusLamp status="running" />}>
  <FactoryFloor
    stations={[
      { id: "intake", label: "Intake", status: "done", variant: "dock", queue: 7 },
      { id: "build", label: "Build", status: "running", variant: "press", load: 0.83, agents: 2 },
      { id: "test", label: "Test", status: "failed", load: 0.71, queue: 3 },
      { id: "ship", label: "Ship", status: "idle", variant: "dock" },
    ]}
    rework={{ from: "test", to: "build", active: true }}
  />
</Panel>;
```

Svelte:

```svelte
<script lang="ts">
  import { isoFloor, isoStation, isoConveyor } from "@/core";
  import { IsoScene, Panel, StatusLamp } from "@/svelte";
</script>

<Panel title="Cell B">
  {#snippet actions()}<StatusLamp status="running" />{/snippet}
  <IsoScene
    extent={[8, 4, 2.4]}
    label="Build cell"
    parts={[
      isoFloor({ size: [8, 4] }),
      isoStation({ at: [1, 1, 0], variant: "press", status: "running" }),
      isoConveyor({ at: [3, 1.65, 0], length: 2.6 }),
      isoStation({ at: [5.6, 1, 0], status: "queued", load: 0.4 }),
    ]}
  />
</Panel>
```

No framework:

```ts
import { factoryFloor, isoScene, toHtml } from "@/core";
const svg = toHtml(isoScene(factoryFloor({ stations }), "floor-1"));
```

Set `data-theme="dark"` on `<html>` for the dark theme.

### Project views

A kanban `Board` (WIP limits, drag-and-drop, keyboard moves), a `Timeline` (schedule with dependencies) and a
`TaskGraph` (dependency graph). The board is controlled: it reports a move, you apply it.

```tsx
import { moveCard, type BoardCard } from "@/core";
import { Board } from "@/react";

const [cards, setCards] = useState<BoardCard[]>(initial);

<Board
  label="Work orders by stage"
  columns={[
    { id: "building", label: "Building", limit: 3 },
    { id: "review", label: "Review", limit: 2 },
  ]}
  cards={cards}
  onMove={(id, column, beforeId) => setCards((c) => moveCard(c, id, column, beforeId))}
/>;
```

Drag with a mouse, press and hold on a touch screen, or focus a card and press `Shift` + arrow keys. Leave out `onMove` for a read-only board.

### More floor parts

```ts
isoRover({
  route: [
    [1, 4, 0],
    [9, 4, 0],
  ],
  loop: "shuttle",
  status: "running",
  carrying: "info",
}); // drives a route
isoCrane({ at: [1, 4, 0], span: 4.5, status: "running", carrying: "info" }); // gantry; put belts or stacks under it
isoShed({ at: [1, 1, 0], status: "running", code: "H1" }); // a hall: lit glazing, smokes while running
isoTank({ at: [7, 1, 0], level: 0.6 }); // something that fills up
isoTower({ at: [5, 1, 0], status: "running", load: 0.8 }); // something that oversees; floors light with load
```

`<FactoryFloor rovers={1} />` adds a cart shuttling along the aisle. A rover's `route` needs at least one waypoint
(one means parked) and a pipe at least two points; fewer is an error that names the part.

### Tracked work items

Pass `items` and each one becomes a crate waiting on the belt into its station. Change an item's `at` and the
crate travels along the belt, into the machine and out the other side. `highlight` picks one out to follow.
A station shows up to four crates in a row; with more waiting, the last place becomes a pile marked `+N`, and
the highlighted crate always keeps a place in the row. `placeItems` is that rule as a pure function.

```tsx
<FactoryFloor
  stations={stations}
  items={[
    { id: "WO-1093", at: "build", status: "running" },
    { id: "WO-1094", at: "test", status: "queued" },
  ]}
  highlight="WO-1093"
/>
```

### Forms, overlays and tables

The plain parts of an app, in the same hand. All of them sit on native elements, so focus, Escape and form
submission behave the way the platform does.

```tsx
import { createToaster, nextSort, sortRows } from "@/core";
import { Checkbox, DataTable, Dialog, Field, Input, Menu, Select, Toaster } from "@/react";

const toaster = createToaster(); // one per app; push from anywhere

<Field label="Title" error={missing ? "A work order needs a title." : undefined}>
  <Input value={title} invalid={missing} onChange={(e) => setTitle(e.target.value)} />
</Field>
<Menu label="Order actions" items={[{ id: "retry", label: "Retry run" }, { id: "scrap", label: "Scrap", danger: true }]} onSelect={run} />
<Dialog open={open} onClose={() => setOpen(false)} title="Scrap WO-1093?" footer={<Button variant="danger">Scrap</Button>}>…</Dialog>
<DataTable label="Recent runs" columns={columns} rows={sortRows(rows, sort)} sort={sort} onSort={(c) => setSort(nextSort(sort, c))} onSelect={open} />
<Toaster toaster={toaster} /> {/* once, near the root */}
```

Sorting, like card moves, is reported rather than performed: the table tells you which header was pressed and
`sortRows` / `nextSort` are there if you want the default behaviour.

A `pending` button stays focusable and announces itself as busy, but ignores presses, including the form
submission a `type="submit"` button would cause. `disabled` is the native attribute and is yours alone.

### More form controls, content and layout

The rest of what an app's plain screens need, on the same rules. Every one is in both shells and on both docs pages
(sections Forms, Content and Layout).

- **Forms**: `Fieldset` (a group with one legend, hint and error), `Radio` / `RadioGroup`, `Choice` (a radio or
  checkbox drawn as a card with a description), `Segmented` (a few exclusive options in a row), `InputGroup` (an
  input with an icon, a prefix, a unit or a button inside its border), and `Textarea` with `autosize`.
- **Content**: `Icon` (24 drawn icons), `Callout` (a message in the status vocabulary, with actions), `Disclosure`
  (native `<details>`), `CodeBlock` with a copy button, `Diff`, `KeyValues`, `EmptyState`, `Divider`,
  `IdentityPlate`, and `Markdown`.
- **Layout**: `AppFrame` (a bar, an aside and a dock around one region that scrolls), `ScrollFollow` (a container that stays at its
  end while the reader is there, and leaves them alone when they scroll up), `Panel` with `footer`, `fill` and
  `scroll`, `Dialog` as a sheet (`side="right"` or `"bottom"`), and `Menu` that opens upwards and can tick items.

```tsx
<AppFrame bar={<Toolbar />} dock={<Composer />} scroll={false}>
  <ScrollFollow label="Transcript" onPinnedChange={setAtEnd}>
    <Markdown text={reply} live={stillArriving} />
  </ScrollFollow>
</AppFrame>
```

`Markdown` is for text you did not write, such as an agent's reply. Raw HTML in it is shown as text, links and
images go through an allowlist of URL schemes (`safeHref`, `safeImageSrc`), and every prefix of a reply draws, so it
can be rendered while it arrives: pass `live` and the text ends in a cursor. A text that only grew is not parsed
again from the start; blocks that were already complete keep their elements. It covers CommonMark's everyday
subset plus tables, task lists and strikethrough. There is no syntax highlighting, and no setext headings,
reference links or footnotes.

A chat for agent sessions is being built on these: its state model, store and the Agent Client Protocol edge
(`src/core/chat/`) are in and tested, including against the real ACP SDK; the views are not in yet.

### Charts with nothing to show

Every chart accepts an empty array, and the number charts skip values that are not finite. An empty chart is a
dotted baseline with "No data yet" and a label that says so; an unknown `YieldGauge` value shows a dash.
`quantile(values, 0.5)` is the same interpolation `CycleStrip` uses, so a headline figure can match the chart.

### Restyling

You own the files, so anything can be edited. Short of that: every component takes `className` / `class`
(merged last, so yours wins), and inner elements carry `data-part` hooks:

```tsx
<AgentCard className="[&_[data-part=name]]:text-base" … />
<Panel level={2} title="…" /> // heading level fits your page outline
```

## What is checked, and what is not

- **Checked by tests** (`npm test`): the pure logic (card moves and drop targets, table sorting, toasts, formatting,
  quantiles, the scene's draw order, rover banding, where tracked crates sit); every chart with empty, single-point
  and non-finite data; the DOM controllers (menu and board keyboard behaviour, drag cleanup); the colour tokens'
  contrast in both themes; the rule checker and registry generator themselves; and a small set of **mounted React
  and Svelte components** (a pending submit button, checkbox and switch inside a form, tabs with disabled and
  removed tabs, tooltip descriptions, element keys).
- **Checked by a script** (`npm run rules`): no raw colours outside `billet.css`, no palette classes, no
  string-built class names, no blur or pills, no framework imports in the core, no barrel or alias imports in
  library files, no one-shot transition or animation longer than 700 ms (loops that show work are exempt).
- **Checked by compiling** (`npm run registry:consumer`): eleven registry items are resolved through their
  `registryDependencies` into an empty folder and type-checked there, so a missing dependency fails the build.
  This does not run the shadcn CLI itself.
- **Checked in a browser** (`npm run a11y`): axe-core, WCAG 2.1 A and AA plus best practices, on all three pages in
  both themes, with the menu, dialog, both sheets and a toast open. Contrast is judged twice (as drawn, and with decorative
  pseudo-elements removed so more text can be measured) and failures from either pass count. About a quarter of
  text nodes still cannot be judged automatically.
- **Not checked**: nobody has used this with a screen reader yet; touch dragging has only been run in an emulated
  phone; native drag-and-drop is exercised by hand in Chromium, not in CI; nothing has been run in Safari, Firefox
  or on Windows.

## Opinions

1. **Motion means compute.** Only things that are working move.
2. **Texture carries meaning.** Hatch = in progress, cross-hatch = scrap, dots = waiting.
3. **One loud colour.** Signal orange is for what is moving now.
4. **Drawn, not floated.** Hairlines and hard offsets; no blur, no glass.
5. **One vocabulary.** Six statuses, the same prop everywhere, in 2D and isometric.

## Built to be composed by coding agents

- `AGENTS.md` — the rules and the layering, stated once.
- `llms.txt` — every core function and prop type, generated from the source.
- `registry.json` — theme, core and each shell as copyable items, generated (`npm run registry`).

## Porting to another framework

A shell needs three things: a renderer for `VNode` (about 30 lines), a `Chart` host that measures width and
tracks the pointer, and markup for the handful of components that take children or events (button, badge, panel,
stat, switch, tabs, tooltip, log stream, the form controls and dialog). Everything else is
`render(coreFunction(props))`.

## License

MIT
