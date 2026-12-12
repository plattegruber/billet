# Billet

A UI library for engineers building software development factories: agent fleets, pipelines, work queues and
the control rooms around them.

- **2D components** — buttons, status lamps, pipelines, agent cards, work-order lists, log streams, meters, stamps.
- **Charts** — trend, sparkline, yield gauge, run tape, flow ribbon, cycle strip, load matrix. Hand-written SVG.
- **Isometric kit** — line-drawn parts (stations, conveyors, crates, stacks, agents, beacons, labels, pipes) on a
  shared grid, plus `FactoryFloor`, which draws a whole line from data.

## One core, thin shells

All drawing, geometry, logic, class recipes and prop types live in `src/core`, which is plain TypeScript with no
framework. `src/react` and `src/svelte` are thin shells that render what the core returns. The same component
names and props work in both, and the core can also emit an HTML/SVG string for servers or pages with no framework.

| Layer | What it is |
|---|---|
| `src/styles/billet.css` | Tokens, textures, motion. Tailwind v4. Light and dark themes. |
| `src/core` | Framework-free. Depends only on `clsx` and `tailwind-merge`. |
| `src/react` | React 19. React Aria Components for tabs and tooltip. |
| `src/svelte` | Svelte 5 (runes). No extra dependencies. |

## Run the docs

```sh
npm install
npm run dev        # React showcase at /, Svelte showcase at /svelte.html, both on a simulated live line
npm run build      # typecheck (tsc + svelte-check) and production build
```

## Use it

Billet is source you copy, not a package you pin. Copy `src/styles/billet.css`, `src/core` and the shell you use.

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
</Panel>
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
  columns={[{ id: "building", label: "Building", limit: 3 }, { id: "review", label: "Review", limit: 2 }]}
  cards={cards}
  onMove={(id, column, beforeId) => setCards((c) => moveCard(c, id, column, beforeId))}
/>
```

Drag with a mouse, or focus a card and press `Shift` + arrow keys. Touch dragging is not built in yet.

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
stat, switch, tabs, tooltip, log stream). Everything else is `render(coreFunction(props))`.

## License

MIT
