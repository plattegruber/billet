import { formatPercent } from "@/lib/format";
import type { Vec3 } from "@/lib/iso";
import { STATUS_META, type Status } from "@/lib/status";
import { IsoConveyor } from "./iso-conveyor";
import { IsoStack } from "./iso-crate";
import { IsoFloor } from "./iso-floor";
import { IsoAgent, IsoLabel, IsoPipe } from "./iso-markers";
import { IsoScene } from "./iso-scene";
import { IsoStation, type IsoStationProps } from "./iso-station";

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
  /** Name painted on the floor. */
  title?: string;
  /** Pixels per world unit. */
  unit?: number;
  className?: string;
}

const W = 2, D = 2, GAP = 2.6, MARGIN = 1.2, BELT = 0.7;

/**
 * A whole production line from data: one station per stage, belts between them, queues in front,
 * workers alongside. A belt runs when the station it feeds is running; everything else derives
 * from each station's `status`. For custom layouts, compose the Iso* parts directly.
 */
export function FactoryFloor({ stations, layout, rework, title, unit = 32, className }: FactoryFloorProps) {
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

  const fromI = rework ? stations.findIndex((s) => s.id === rework.from) : -1;
  const toI = rework ? stations.findIndex((s) => s.id === rework.to) : -1;
  let route: Vec3[] | null = null;
  if (fromI >= 0 && toI >= 0) {
    const [fx, fy] = pos(fromI), [tx, ty] = pos(toI);
    // Leave toward the aisle, travel along it, arrive at the target's aisle-side edge.
    const edge = (i: number, y: number) => (cell(i).row === 0 ? y + D : y);
    route = [[fx + W / 2, edge(fromI, fy), 0], [fx + W / 2, aisle, 0], [tx + W + 0.45, aisle, 0], [tx + W + 0.45, edge(toI, ty) + (cell(toI).row === 0 ? 0.12 : -0.12), 0]];
  }

  return (
    <IsoScene extent={[floorW, floorD, 2.7]} unit={unit} label={`Factory floor. ${summary}.`} className={className}>
      <IsoFloor size={[floorW, floorD]} title={title} />
      {route && <IsoPipe tone="warn" flow={rework?.active} dashed points={route} />}
      {stations.flatMap((s, i) => {
        const [x, y] = pos(i);
        const { row } = cell(i);
        const h = s.variant === "dock" ? 0.22 : 1.3;
        const active = STATUS_META[s.status].active;
        const next = stations[i + 1];
        const parts = [
          <IsoStation key={s.id} at={[x, y, 0]} variant={s.variant} status={s.status} load={s.load} code={String(i + 1).padStart(2, "0")} />,
          <IsoLabel
            key={`${s.id}-label`}
            at={row === 0 ? [x + 0.2, y + 0.2, h] : [x + 0.2, y + D - 0.2, h]}
            title={s.label}
            status={s.status}
            detail={s.detail ?? (s.load !== undefined ? `${formatPercent(s.load)} load` : STATUS_META[s.status].label)}
            rise={row === 1 ? 18 : s.variant === "dock" ? 42 : 30}
          />,
        ];
        if (next) {
          const turn = cell(i + 1).row !== row;
          const belt = {
            running: STATUS_META[next.status].active,
            items: next.status === "idle" ? 0 : 2,
            tone: next.status === "failed" || next.status === "blocked" ? STATUS_META[next.status].tone : ("signal" as const),
            period: 3.2,
          };
          parts.push(
            turn ? (
              <IsoConveyor key={`${s.id}-belt`} at={[x + (W - BELT) / 2, y + D, 0]} axis="y" length={GAP} {...belt} />
            ) : row === 0 ? (
              <IsoConveyor key={`${s.id}-belt`} at={[x + W, y + (D - BELT) / 2, 0]} length={GAP} {...belt} />
            ) : (
              <IsoConveyor key={`${s.id}-belt`} at={[x - GAP, y + (D - BELT) / 2, 0]} length={GAP} reverse {...belt} />
            ),
          );
        }
        if (s.queue) parts.push(<IsoStack key={`${s.id}-queue`} at={[x - 0.2, y + D + 0.4, 0]} count={s.queue} />);
        for (let a = 0; a < Math.min(s.agents ?? 0, 3); a++) {
          parts.push(<IsoAgent key={`${s.id}-agent${a}`} at={[x + 1.5 + a * 0.5, y + D + 0.35 + (a % 2) * 0.4, 0]} status={active ? "running" : "idle"} />);
        }
        return parts;
      })}
    </IsoScene>
  );
}
