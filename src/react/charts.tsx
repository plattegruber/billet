import { useId, useLayoutEffect, useRef, useState } from "react";
import {
  CHART_TIP_CLASS,
  cn,
  cycleStrip,
  flowRibbon,
  loadMatrix,
  runTape,
  sparkline,
  taskGraph,
  timeline,
  trendChart,
  yieldGauge,
  type ChartFn,
  type CycleStripProps as CoreCycleStripProps,
  type FlowRibbonProps as CoreFlowRibbonProps,
  type LoadMatrixProps as CoreLoadMatrixProps,
  type RunTapeProps as CoreRunTapeProps,
  type SparklineProps as CoreSparklineProps,
  type TaskGraphProps as CoreTaskGraphProps,
  type TimelineProps as CoreTimelineProps,
  type TrendChartProps as CoreTrendChartProps,
  type YieldGaugeProps as CoreYieldGaugeProps,
} from "@/core";
import { render } from "./view";

type WithClassName<P> = P & { className?: string };

/**
 * Hosts any core chart function: measures the available width, tracks the pointer, and renders the drawing,
 * the hover readout and the screen-reader table the function returns. Use it for your own `ChartFn`s too.
 */
export function Chart<P>({ chart, props, className }: { chart: ChartFn<P>; props: P; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [width, setWidth] = useState(320);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(1, Math.floor(el.clientWidth)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { svg, tip, table } = chart(props, { width, pointer, id: `bl${id}` });
  return (
    <div
      ref={ref}
      className={cn("relative w-full", className)}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setPointer({ x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onPointerLeave={() => setPointer(null)}
    >
      {render(svg)}
      {tip && (
        <div aria-hidden className={cn(CHART_TIP_CLASS, tip.flip ? "-translate-x-[calc(100%+8px)]" : "translate-x-2")} style={{ left: tip.x, top: tip.y }}>
          {tip.title && <div className="opacity-70">{tip.title}</div>}
          {tip.rows.map((row, i) => (
            <div key={i} className="flex items-center gap-1.5">
              {row.color && <span className="inline-block h-0.5 w-2.5" style={{ background: row.color }} />}
              <span>{row.label}</span>
              {row.value !== undefined && <span className="ml-auto pl-3 font-semibold">{row.value}</span>}
            </div>
          ))}
        </div>
      )}
      {table && (
        <div className="sr-only">
          <table>
            <caption>{table.caption}</caption>
            {table.head && <thead><tr>{table.head.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>}
            <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const wrap = <P,>(chart: ChartFn<P>) =>
  function BilletChart({ className, ...props }: WithClassName<P>) {
    return <Chart chart={chart} props={props as P} className={className} />;
  };

export type SparklineProps = WithClassName<CoreSparklineProps>;
export const Sparkline = wrap(sparkline);
export type TrendChartProps = WithClassName<CoreTrendChartProps>;
export const TrendChart = wrap(trendChart);
export type YieldGaugeProps = WithClassName<CoreYieldGaugeProps>;
export const YieldGauge = wrap(yieldGauge);
export type RunTapeProps = WithClassName<CoreRunTapeProps>;
export const RunTape = wrap(runTape);
export type FlowRibbonProps = WithClassName<CoreFlowRibbonProps>;
export const FlowRibbon = wrap(flowRibbon);
export type CycleStripProps = WithClassName<CoreCycleStripProps>;
export const CycleStrip = wrap(cycleStrip);
export type LoadMatrixProps = WithClassName<CoreLoadMatrixProps>;
export const LoadMatrix = wrap(loadMatrix);
export type TimelineProps = WithClassName<CoreTimelineProps>;
export const Timeline = wrap(timeline);
export type TaskGraphProps = WithClassName<CoreTaskGraphProps>;
export const TaskGraph = wrap(taskGraph);
