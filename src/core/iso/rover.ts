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
  /** Seconds for one trip along the route. */
  period?: number;
  /** Seconds into the trip to start at, so several rovers on one route are spread out. */
  delay?: number;
  /** Tone of the crate on its deck. Omit for an empty deck. */
  carrying?: Tone;
  /** 0–1 position along the route while it is not driving. */
  progress?: number;
  depth?: number;
  key?: string;
}

/**
 * A cart that drives a route across the floor: an AMR, a courier between stations, a job in transit.
 * A moving part cannot re-sort as it travels, so route rovers through open aisles; by default it sorts at the
 * nearest point of its route.
 */
export function isoRover({ route, loop = "circuit", status = "running", period = 8, delay = 0, carrying, progress = 0, depth, key }: IsoRoverProps): IsoPart {
  const L = 0.62, Wd = 0.46, H = 0.16, lift = 0.07;
  const nearest = route.reduce((best, p) => (p[0] + p[1] > best[0] + best[1] ? p : best), route[0]);
  return {
    at: nearest,
    footprint: [0, 0],
    layer: 0,
    depth,
    key,
    render: (ctx) => {
      const { unit, offset } = ctx;
      const meta = STATUS_META[status];
      const pts = route.map((p) => project(add(offset, p), unit).map((n) => n.toFixed(1)).join(" "));
      const path = `path("M${pts.join("L")}${loop === "circuit" ? "Z" : ""}")`;
      // Drawn around the origin: the route moves that origin.
      const local = { ...ctx, offset: [0, 0, 0] as Vec3 };
      const wheel = unit * 0.085;
      const [mx, my] = project([-L / 2 + 0.06, -Wd / 2 + 0.06, lift + H], unit);
      return h(
        "g",
        {
          style: {
            "offset-path": path,
            "offset-rotate": "0deg",
            "offset-distance": `${(Math.min(1, Math.max(0, progress)) * 100).toFixed(1)}%`,
            ...(meta.active && {
              animation: `iso-route ${period}s ${loop === "shuttle" ? "ease-in-out" : "linear"} infinite ${loop === "shuttle" ? "alternate" : "normal"}`,
              "animation-delay": `${(-delay).toFixed(2)}s`,
            }),
          },
        },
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
        carrying && drawBox(local, { key: "crate", at: [-0.1, -0.15, lift + H], size: [0.3, 0.3, 0.3], tone: carrying, top: "tint", left: "tint", right: "hatch" }),
        h("line", { x1: mx, y1: my, x2: mx, y2: my - unit * 0.3, stroke: INK, "stroke-width": 1.25 }),
        h("circle", { cx: mx, cy: my - unit * 0.3, r: 2.2, fill: status === "idle" ? "var(--color-surface)" : TONE_VAR[meta.tone], stroke: INK, "stroke-width": 1, class: status === "failed" ? "animate-blink" : undefined }),
      );
    },
  };
}
