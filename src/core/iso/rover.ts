import { STATUS_META, TONE_VAR, type Status, type Tone } from "../status";
import { h } from "../vnode";
import { drawBox } from "./parts";
import { add, project, type Vec3 } from "./projection";
import type { IsoPart } from "./scene";

const INK = "var(--color-ink)";

export interface IsoRoverProps {
  /** Waypoints on the floor in world units (the rover's centre). It drives them in order. */
  route: Vec3[];
  /** circuit = after the last waypoint, drive back to the first. shuttle = drive to the end and back the same way. */
  loop?: "circuit" | "shuttle";
  /** It drives only while running. Blocked and failed rovers stop where `progress` puts them. */
  status?: Status;
  /** Seconds for one trip along the route (a shuttle takes this long each way). */
  period?: number;
  /** Seconds into the trip to start at, so several rovers on one route are spread out. */
  delay?: number;
  /** Tone of the crate on its deck. Omit for an empty deck. */
  carrying?: Tone;
  /** 0–1 position along the route while it is not driving. */
  progress?: number;
  /** Fix the draw order yourself. By default the rover works it out as it moves. */
  depth?: number;
  key?: string;
}

/**
 * A cart that drives a route across the floor: an AMR, a courier between stations, a job in transit.
 * It is drawn once for each place in the drawing order that its route passes through, and only the copy for
 * where it is now is visible, so it passes behind and in front of other objects without any script.
 */
export function isoRover({
  route,
  loop = "circuit",
  status = "running",
  period = 8,
  delay = 0,
  carrying,
  progress = 0,
  depth,
  key,
}: IsoRoverProps): IsoPart {
  const L = 0.62,
    Wd = 0.46,
    H = 0.16,
    lift = 0.07;
  const meta = STATUS_META[status];
  // The whole cycle as one closed path: a shuttle drives out and back.
  const cycle = loop === "circuit" ? [...route, route[0]] : [...route, ...route.slice(0, -1).reverse()];
  const total = (loop === "circuit" ? 1 : 2) * period;
  const still = Math.min(1, Math.max(0, progress)) * (loop === "circuit" ? 1 : 0.5);
  // Distance along the path is measured on screen (that is what offset-distance uses); x and y units are equal there.
  const lengths = cycle
    .slice(1)
    .map((p, i) => Math.hypot(...project([p[0] - cycle[i][0], p[1] - cycle[i][1], p[2] - cycle[i][2]], 1)));
  const sum = lengths.reduce((a, b) => a + b, 0) || 1;
  const stops = lengths.reduce<number[]>((acc, l) => [...acc, acc[acc.length - 1] + l / sum], [0]);
  const nearest = route.reduce((best, p) => (p[0] + p[1] > best[0] + best[1] ? p : best), route[0]);

  /** One drawing of the rover. `show` = the parts of the cycle (0–1) during which this copy is the visible one. */
  const copy = (
    sortDepth: number | undefined,
    show: [number, number][] | null,
    copyKey: string | undefined,
  ): IsoPart => ({
    at: nearest,
    footprint: [0, 0],
    layer: 0,
    depth: sortDepth,
    key: copyKey,
    render: (ctx) => {
      const { unit, offset } = ctx;
      const pts = cycle.slice(0, loop === "circuit" ? -1 : undefined).map((p) =>
        project(add(offset, p), unit)
          .map((n) => n.toFixed(1))
          .join(" "),
      );
      const path = `path("M${pts.join("L")}${loop === "circuit" ? "Z" : ""}")`;
      // Drawn around the origin: the route moves that origin.
      const local = { ...ctx, offset: [0, 0, 0] as Vec3 };
      const wheel = unit * 0.085;
      const [mx, my] = project([-L / 2 + 0.06, -Wd / 2 + 0.06, lift + H], unit);
      const shownAt = (f: number) => !show || show.some(([a, b]) => f >= a - 1e-6 && f <= b + 1e-6);
      const pct = (f: number) => `${(f * 100).toFixed(2)}%`;
      const first = shownAt(0) ? "visible" : "hidden";
      const frames =
        show &&
        `0%,100%{visibility:${first}}${show.map(([a, b]) => `${a > 1e-6 ? `${pct(a)}{visibility:visible}` : ""}${b < 1 - 1e-6 ? `${pct(b)}{visibility:hidden}` : ""}`).join("")}`;
      const name = frames && `iso-vis-${hash(frames)}`;
      return h(
        "g",
        {
          style: {
            "offset-path": path,
            "offset-rotate": "0deg",
            "offset-distance": pct(still),
            visibility: shownAt(still) ? "visible" : "hidden",
            ...(meta.active && {
              animation: `iso-route ${total}s linear infinite${name ? `, ${name} ${total}s step-end infinite` : ""}`,
              "animation-delay": `${(-delay).toFixed(2)}s`,
            }),
          },
        },
        name && h("style", { key: "vis" }, `@keyframes ${name}{${frames}}`),
        h("ellipse", { cx: 0, cy: unit * 0.02, rx: unit * 0.42, ry: unit * 0.2, fill: INK, opacity: 0.14 }),
        drawBox(local, {
          at: [-L / 2, -Wd / 2, lift],
          size: [L, Wd, H],
          tone: meta.tone,
          top: status === "idle" ? "paper" : "tint",
          left: "paper",
          right: "dense",
          decals: { left: [0.2, 0.8].map((f) => h("circle", { cx: L * unit * f, cy: H * unit, r: wheel, fill: INK })) },
        }),
        carrying &&
          drawBox(local, {
            key: "crate",
            at: [-0.1, -0.15, lift + H],
            size: [0.3, 0.3, 0.3],
            tone: carrying,
            top: "tint",
            left: "tint",
            right: "hatch",
          }),
        h("line", { x1: mx, y1: my, x2: mx, y2: my - unit * 0.3, stroke: INK, "stroke-width": 1.25 }),
        h("circle", {
          cx: mx,
          cy: my - unit * 0.3,
          r: 2.2,
          fill: status === "idle" ? "var(--color-surface)" : TONE_VAR[meta.tone],
          stroke: INK,
          "stroke-width": 1,
          class: status === "failed" ? "animate-blink" : undefined,
        }),
      );
    },
  });

  const whole = copy(depth, null, key);
  if (depth !== undefined) return whole;
  return {
    ...whole,
    expand: (objects) => {
      // Walk the cycle in small steps. At each step the rover belongs just after the last object it is in front of.
      const STEPS = 240;
      const slotAt = (f: number) => {
        const i = Math.max(0, Math.min(cycle.length - 2, stops.findIndex((s, k) => k > 0 && f <= s + 1e-9) - 1));
        const t = (f - stops[i]) / (stops[i + 1] - stops[i] || 1);
        const px = cycle[i][0] + (cycle[i + 1][0] - cycle[i][0]) * t,
          py = cycle[i][1] + (cycle[i + 1][1] - cycle[i][1]) * t;
        let slot = -1;
        objects.forEach((o, k) => {
          if (px > o.min[0] && py > o.min[1]) slot = k;
        });
        return slot;
      };
      const shows = new Map<number, [number, number][]>();
      let start = 0,
        current = slotAt(0);
      for (let n = 1; n <= STEPS; n++) {
        const slot = n === STEPS ? NaN : slotAt(n / STEPS);
        if (slot === current) continue;
        shows.set(current, [...(shows.get(current) ?? []), [start / STEPS, n / STEPS]]);
        start = n;
        current = slot;
      }
      if (shows.size === 1) return [{ after: [...shows.keys()][0], part: whole }];
      return [...shows].map(([after, show]) => ({
        after,
        part: copy(undefined, show, `${key ?? "rover"}-slot${after}`),
      }));
    },
  };
}

function hash(text: string) {
  let n = 5381;
  for (let i = 0; i < text.length; i++) n = (Math.imul(n, 33) ^ text.charCodeAt(i)) >>> 0;
  return n.toString(36);
}
