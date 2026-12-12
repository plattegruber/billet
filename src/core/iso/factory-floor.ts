import { formatPercent } from "../format";
import { STATUS_META, type Status } from "../status";
import { isoAgent, isoConveyor, isoFloor, isoLabel, isoPipe, isoStack, isoStation, type IsoStationProps } from "./parts";
import type { Vec3 } from "./projection";
import { isoRover } from "./rover";
import type { IsoChild, IsoSceneProps } from "./scene";

export interface FloorStation {
  id: string;
  label: string;
  status: Status;
  variant?: IsoStationProps["variant"];
  /** 0–1 utilisation. */
  load?: number;
  /** Units of work waiting in front of this station. */
  queue?: number;
  /** Workers currently assigned here. */
  agents?: number;
  /** Overrides the label's second line. */
  detail?: string;
}

export interface FactoryFloorProps {
  /** Stations in line order. Work flows from the first to the last. */
  stations: FloorStation[];
  /**
   * line = one straight run. u = out along the back row and home along the front row (a U-shaped cell),
   * which keeps long lines compact. Default: `u` when there are more than four stations.
   */
  layout?: "line" | "u";
  /** Draws a rework loop from one station back to an earlier one (both by id). */
  rework?: { from: string; to: string; active?: boolean };
  /** Carts that shuttle along the aisle. They drive while any station is running. Default 0. */
  rovers?: number;
  /** Name painted on the floor. */
  title?: string;
  /** Pixels per world unit. Default 32. */
  unit?: number;
  class?: string;
}

const W = 2, D = 2, GAP = 2.6, MARGIN = 1.2, BELT = 0.7;

/**
 * A whole production line from data: one station per stage, belts between them, queues in front, workers
 * alongside. A belt runs when the station it feeds is running; everything else derives from each station's
 * `status`. Returns scene props: pass them to `isoScene` or the shell's `IsoScene`, or add your own parts first.
 */
export function factoryFloor({ stations, layout, rework, rovers = 0, title, unit = 32, class: className }: FactoryFloorProps): IsoSceneProps {
  const n = stations.length;
  const u = (layout ?? (n > 4 ? "u" : "line")) === "u";
  const cols = u ? Math.ceil(n / 2) : n;
  const rows = u ? 2 : 1;
  const floorW = MARGIN * 2 + cols * W + (cols - 1) * GAP;
  const floorD = MARGIN + rows * D + (rows - 1) * GAP + 1.9;
  // Back row runs left→right; the front row comes home right→left.
  const cell = (i: number) => (i < cols ? { col: i, row: 0 } : { col: cols - 1 - (i - cols), row: 1 });
  const pos = (i: number): [number, number] => [MARGIN + cell(i).col * (W + GAP), MARGIN + cell(i).row * (D + GAP)];
  const aisle = MARGIN + D + 2.05;
  const summary = stations.map((s) => `${s.label} ${STATUS_META[s.status].label.toLowerCase()}${s.queue ? `, ${s.queue} queued` : ""}`).join("; ");

  const parts: IsoChild[] = [isoFloor({ size: [floorW, floorD], title })];

  const fromI = rework ? stations.findIndex((s) => s.id === rework.from) : -1;
  const toI = rework ? stations.findIndex((s) => s.id === rework.to) : -1;
  if (fromI >= 0 && toI >= 0) {
    const [fx, fy] = pos(fromI), [tx, ty] = pos(toI);
    // Leave toward the aisle, travel along it, arrive at the target's aisle-side edge.
    const edge = (i: number, y: number) => (cell(i).row === 0 ? y + D : y);
    const route: Vec3[] = [[fx + W / 2, edge(fromI, fy), 0], [fx + W / 2, aisle, 0], [tx + W + 0.45, aisle, 0], [tx + W + 0.45, edge(toI, ty) + (cell(toI).row === 0 ? 0.12 : -0.12), 0]];
    parts.push(isoPipe({ key: "rework", tone: "warn", flow: rework?.active, dashed: true, points: route }));
  }

  stations.forEach((s, i) => {
    const [x, y] = pos(i);
    const { row } = cell(i);
    const hgt = s.variant === "dock" ? 0.22 : 1.3;
    const active = STATUS_META[s.status].active;
    const next = stations[i + 1];
    parts.push(
      isoStation({ key: s.id, at: [x, y, 0], variant: s.variant, status: s.status, load: s.load, code: String(i + 1).padStart(2, "0") }),
      isoLabel({
        key: `${s.id}-label`,
        at: row === 0 ? [x + 0.2, y + 0.2, hgt] : [x + 0.2, y + D - 0.2, hgt],
        title: s.label,
        status: s.status,
        detail: s.detail ?? (s.load !== undefined ? `${formatPercent(s.load)} load` : STATUS_META[s.status].label),
        rise: row === 1 ? 18 : s.variant === "dock" ? 42 : 30,
      }),
    );
    if (next) {
      const belt = {
        key: `${s.id}-belt`,
        length: GAP,
        running: STATUS_META[next.status].active,
        items: next.status === "idle" ? 0 : 2,
        tone: next.status === "failed" || next.status === "blocked" ? STATUS_META[next.status].tone : ("signal" as const),
        period: 3.2,
      };
      if (cell(i + 1).row !== row) parts.push(isoConveyor({ ...belt, at: [x + (W - BELT) / 2, y + D, 0], axis: "y" }));
      else if (row === 0) parts.push(isoConveyor({ ...belt, at: [x + W, y + (D - BELT) / 2, 0] }));
      else parts.push(isoConveyor({ ...belt, at: [x - GAP, y + (D - BELT) / 2, 0], reverse: true }));
    }
    if (s.queue) parts.push(isoStack({ key: `${s.id}-queue`, at: [x - 0.2, y + D + 0.4, 0], count: s.queue }));
    for (let a = 0; a < Math.min(s.agents ?? 0, 3); a++) {
      parts.push(isoAgent({ key: `${s.id}-agent${a}`, at: [x + 1.5 + a * 0.5, y + D + 0.35 + (a % 2) * 0.4, 0], status: active ? "running" : "idle" }));
    }
  });

  const working = stations.some((s) => STATUS_META[s.status].active);
  const lane = MARGIN + D + 1.3;
  for (let r = 0; r < Math.min(rovers, 3); r++) {
    const period = 9 + r * 2.5;
    parts.push(
      isoRover({
        key: `rover${r}`,
        route: [[MARGIN + 0.3, lane + r * 0.1, 0], [floorW - MARGIN - (u ? W : 0.3), lane + r * 0.1, 0]],
        loop: "shuttle",
        status: working ? "running" : "idle",
        carrying: r % 2 === 0 ? "info" : undefined,
        period,
        delay: (r * period) / Math.min(rovers, 3),
        progress: (r + 0.5) / Math.min(rovers, 3),
      }),
    );
  }

  return { extent: [floorW, floorD, 2.7], unit, label: `Factory floor. ${summary}.`, parts, class: className };
}
