import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { ChartTip } from "./chart-kit";

export interface LoadMatrixRow {
  id: string;
  label: string;
  /** 0–1 per column. */
  values: number[];
}

export interface LoadMatrixProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  rows: LoadMatrixRow[];
  /** One label per column; a few are printed, all show on hover. */
  columns: string[];
  /** Values at or above this are saturated and drawn in the signal colour. Default 0.9. */
  saturation?: number;
  /** Accessible summary. */
  label: string;
}

/**
 * Utilisation as a punch card: each cell's ink area is its load, so the pattern reads
 * without relying on colour. Saturated cells switch to the signal colour — those are your bottlenecks.
 */
export function LoadMatrix({ rows, columns, saturation = 0.9, label, className, ...props }: LoadMatrixProps) {
  const [hover, setHover] = useState<{ r: number; c: number; x: number; y: number } | null>(null);
  const every = Math.max(1, Math.ceil(columns.length / 6));
  return (
    <div {...props} className={cn("relative", className)} onPointerLeave={() => setHover(null)}>
      <div role="img" aria-label={label} className="grid items-center gap-x-2 gap-y-0.5" style={{ gridTemplateColumns: "max-content 1fr" }}>
        {rows.map((row, ri) => (
          <div key={row.id} className="contents">
            <span className={cn("num text-[11px] transition-colors", hover?.r === ri ? "text-ink" : "text-ink-3")}>{row.label}</span>
            <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
              {row.values.map((v, ci) => {
                const t = Math.min(1, Math.max(0, v));
                const hot = t >= saturation;
                return (
                  <div
                    key={ci}
                    className={cn("relative flex aspect-square max-h-5 items-center justify-center bg-sunk", hover?.c === ci && hover.r === ri && "outline-1 outline-ink")}
                    onPointerEnter={(e) => {
                      const cell = e.currentTarget.getBoundingClientRect();
                      const host = e.currentTarget.closest("[role=img]")!.getBoundingClientRect();
                      setHover({ r: ri, c: ci, x: cell.left - host.left + cell.width / 2, y: cell.top - host.top - 24 });
                    }}
                  >
                    {t > 0.02 && (
                      <span
                        className={cn("block transition-[width,height] duration-300 ease-snap", hot ? "bg-signal" : "bg-ink")}
                        style={{ width: `${Math.sqrt(t) * 100}%`, height: `${Math.sqrt(t) * 100}%` }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <span />
        <div className="grid gap-0.5 pt-1" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
          {columns.map((c, i) => (
            <span key={i} className="num overflow-visible text-[10px] whitespace-nowrap text-ink-3">{i % every === 0 ? c : ""}</span>
          ))}
        </div>
      </div>
      {hover && (
        <ChartTip x={hover.x} y={hover.y} flip={hover.c > columns.length * 0.6}>
          {rows[hover.r].label} · {columns[hover.c]} · <span className="font-semibold">{formatPercent(rows[hover.r].values[hover.c])}</span>
        </ChartTip>
      )}
      <div className="sr-only"><table>
        <caption>{label}</caption>
        <thead><tr><th />{columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}><th>{r.label}</th>{r.values.map((v, i) => <td key={i}>{formatPercent(v)}</td>)}</tr>)}</tbody>
      </table></div>
    </div>
  );
}
