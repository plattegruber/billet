# Billet

A UI component library for engineers building software development factories: agent fleets, pipelines,
work queues and the control rooms around them.

- **2D components** — buttons, status lamps, pipelines, agent cards, work-order lists, log streams, meters, stamps.
- **Charts** — trend, sparkline, yield gauge, run tape, flow ribbon, cycle strip, load matrix. Hand-written SVG.
- **Isometric kit** — composable line-drawn parts (stations, conveyors, crates, stacks, agents, beacons, labels,
  pipes) on a shared grid, plus `FactoryFloor`, which draws a whole line from data.

React 19 · TypeScript · Tailwind v4 · React Aria Components. Light and dark themes.

## Run the docs

```sh
npm install
npm run dev        # showcase with a simulated live line
npm run build      # typecheck + production build of the docs
```

## Use it

Billet is source you copy, not a package you pin. Either copy `src/styles/billet.css`, `src/lib` and the
components you want, or point the shadcn CLI at `registry.json`. Then:

```tsx
import "@/styles/billet.css";
import { FactoryFloor, Panel, Pipeline, StatusLamp } from "@/index";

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

Set `data-theme="dark"` on `<html>` for the dark theme.

## Opinions

1. **Motion means compute.** Only things that are working move.
2. **Texture carries meaning.** Hatch = in progress, cross-hatch = scrap, dots = waiting.
3. **One loud colour.** Signal orange is for what is moving now.
4. **Drawn, not floated.** Hairlines and hard offsets; no blur, no glass.
5. **One vocabulary.** Six statuses, the same prop everywhere, in 2D and isometric.

## Built to be composed by coding agents

- `AGENTS.md` — the rules, stated once.
- `llms.txt` — every component with its full props, generated from the source.
- `registry.json` — shadcn-compatible registry, generated from the source (`npm run registry`).
- Flat files, one component per file, literal Tailwind classes, semantic tokens, no hidden theme provider.

## License

MIT
