import { STATUS_META, TONE_VAR, type Status } from "../status";
import { statusGlyph } from "../ui/status-lamp";
import { h, type VNode } from "../vnode";
import { texturePattern, type ChartFn } from "./kit";

export interface TimelineRow {
  id: string;
  label: string;
  /** Start and end on the same numeric scale as the chart's `start`/`end` (hours, days, sprint numbers …). */
  start: number;
  end: number;
  status: Status;
  /** 0–1: how much of a running bar is complete. */
  progress?: number;
  /** Ids of rows this one waits for. Drawn as elbow connectors. */
  after?: string[];
}

export interface TimelineProps {
  rows: TimelineRow[];
  /** Domain of the time axis. */
  start: number;
  end: number;
  /** Axis marks. You supply the labels, so the scale can be anything. */
  ticks: { at: number; label: string }[];
  /** Position of the "now" line. */
  now?: number;
  /** Format a time value for the tooltip. */
  format?: (t: number) => string;
  /** Accessible summary. */
  label: string;
}

const clip = (s: string, px: number, per = 6.3) =>
  s.length * per <= px ? s : `${s.slice(0, Math.max(1, Math.floor(px / per) - 1))}…`;

/**
 * A schedule (Gantt) view. The fill tells you the state of each bar without a legend lookup:
 * solid = done, solid + hatch = running (done part + remaining part), dots = waiting, hatch = blocked,
 * cross-hatch = failed, dashed outline = not started.
 */
export const timeline: ChartFn<TimelineProps> = (
  { rows, start, end, ticks, now, format = String, label },
  { width, pointer, id },
) => {
  const labelW = Math.min(180, Math.max(90, width * 0.32));
  const rowH = 26,
    top = 24,
    barH = 14;
  const height = top + rows.length * rowH + 6;
  const iw = Math.max(10, width - labelW - 8);
  const x = (t: number) => labelW + ((t - start) / (end - start || 1)) * iw;
  const yOf = (i: number) => top + i * rowH;
  const index = new Map(rows.map((r, i) => [r.id, i]));
  const hi = pointer ? Math.floor((pointer.y - top) / rowH) : -1;
  const hover = hi >= 0 && hi < rows.length ? hi : null;
  const pat = (k: string) => `url(#${id}${k})`;

  /** Does any of this row fall inside the visible window? */
  const visible = (r: TimelineRow) => r.end >= start && r.start <= end;

  const bar = (r: TimelineRow, i: number): VNode => {
    const mid = yOf(i) + rowH / 2;
    // Wholly outside the window: say which way it lies. Drawing a stub at the edge would claim it happens there.
    if (!visible(r)) {
      const before = r.end < start;
      const ex = before ? labelW + 2 : labelW + iw - 2;
      return h("path", {
        "data-part": before ? "earlier" : "later",
        d: before ? `M${ex + 5} ${mid - 4}l-5 4 5 4` : `M${ex - 5} ${mid - 4}l5 4-5 4`,
        fill: "none",
        stroke: "var(--color-ink-3)",
        "stroke-width": 1.25,
      });
    }
    const x1 = x(Math.max(r.start, start)),
      x2 = x(Math.min(r.end, end));
    const box = { x: x1, y: mid - barH / 2, width: Math.max(3, x2 - x1), height: barH };
    const color = TONE_VAR[STATUS_META[r.status].tone];
    switch (r.status) {
      case "done":
        return h("rect", { ...box, fill: "var(--color-ink)" });
      case "running": {
        const p = Math.min(1, Math.max(0, r.progress ?? 0.5));
        // Progress is a share of the whole task, so find the moment it has reached and clip that to the window.
        const doneUntil = r.start + (r.end - r.start) * p;
        const doneW = Math.max(0, Math.min(x2, x(Math.min(doneUntil, end))) - x1);
        return h(
          "g",
          null,
          h("rect", { ...box, fill: pat("run") }),
          doneW > 0 && h("rect", { key: "done", ...box, width: Math.min(box.width, doneW), fill: color }),
          h("rect", { ...box, fill: "none", stroke: color, "stroke-width": 1.25 }),
        );
      }
      case "queued":
        return h("rect", { ...box, fill: pat("wait"), stroke: color, "stroke-width": 1.25 });
      case "blocked":
        return h("rect", { ...box, fill: pat("block"), stroke: color, "stroke-width": 1.25 });
      case "failed":
        return h("rect", { ...box, fill: pat("fail"), stroke: color, "stroke-width": 1.25 });
      default:
        return h("rect", {
          ...box,
          fill: "none",
          stroke: "var(--color-ink-3)",
          "stroke-width": 1.25,
          "stroke-dasharray": "3 3",
        });
    }
  };

  const links: VNode[] = [];
  rows.forEach((r, i) =>
    r.after?.forEach((dep) => {
      const j = index.get(dep);
      // a link to or from a task outside the window would point at nothing
      if (j === undefined || !visible(r) || !visible(rows[j])) return;
      // drop from the predecessor's edge, then run along the successor's row into its start
      const p = rows[j];
      const xs = x(Math.max(r.start, start)),
        yt = yOf(i) + rowH / 2;
      const xv = Math.max(x(Math.max(p.start, start)) + 3, Math.min(x(Math.min(p.end, end)) - 3, xs - 9));
      const ys = yOf(j) + rowH / 2 + (i > j ? barH / 2 : -barH / 2);
      const lit = hover === i || hover === j;
      links.push(
        h(
          "g",
          { key: `${dep}>${r.id}`, opacity: hover === null || lit ? 1 : 0.3 },
          h("path", {
            d: `M${xv} ${ys}V${yt}H${xs - 1}`,
            fill: "none",
            stroke: lit ? "var(--color-ink)" : "var(--color-ink-3)",
            "stroke-width": 1,
          }),
          h("path", { d: `M${xs - 1} ${yt}l-5-3v6Z`, fill: lit ? "var(--color-ink)" : "var(--color-ink-3)" }),
        ),
      );
    }),
  );

  const hr = hover !== null ? rows[hover] : null;
  return {
    svg: h(
      "svg",
      { width, height, role: "img", "aria-label": label, class: "block" },
      h(
        "defs",
        null,
        texturePattern(`${id}run`, "hatch", "var(--color-signal)", 4),
        texturePattern(`${id}wait`, "dots", "var(--color-info)", 4),
        texturePattern(`${id}block`, "hatch", "var(--color-warn)", 4),
        texturePattern(`${id}fail`, "cross", "var(--color-fail)", 4),
      ),
      hover !== null &&
        h("rect", { key: "hover", x: 0, y: yOf(hover), width, height: rowH, fill: "var(--color-sunk)" }),
      ticks.map((t) =>
        h(
          "g",
          { key: `t${t.at}` },
          h("line", {
            x1: x(t.at),
            x2: x(t.at),
            y1: top - 4,
            y2: height - 6,
            stroke: "var(--color-line)",
            "stroke-dasharray": "1 3",
          }),
          !(now !== undefined && Math.abs(x(t.at) - x(now)) < 34) &&
            h(
              "text",
              {
                key: "t",
                x: x(t.at) + (x(t.at) > width - 40 ? -3 : 3),
                y: 11,
                "text-anchor": x(t.at) > width - 40 ? "end" : "start",
                class: "num fill-ink-3 text-[10px]",
              },
              t.label,
            ),
        ),
      ),
      h("line", { x1: 0, x2: width, y1: top - 4.5, y2: top - 4.5, stroke: "var(--color-ink)" }),
      rows.map((r, i) =>
        h(
          "g",
          { key: `l${r.id}` },
          h(
            "g",
            {
              transform: `translate(2 ${yOf(i) + rowH / 2 - 5}) scale(0.83)`,
              style: { color: TONE_VAR[STATUS_META[r.status].tone] },
            },
            statusGlyph(r.status),
          ),
          h("text", { x: 18, y: yOf(i) + rowH / 2 + 3.5, class: "fill-ink text-[11px]" }, clip(r.label, labelW - 26)),
        ),
      ),
      h("g", { key: "links" }, links),
      rows.map((r, i) => h("g", { key: `b${r.id}` }, bar(r, i))),
      now !== undefined &&
        now >= start &&
        now <= end &&
        h(
          "g",
          { key: "now" },
          h("line", {
            x1: x(now),
            x2: x(now),
            y1: top - 4,
            y2: height - 4,
            stroke: "var(--color-signal)",
            "stroke-width": 1.5,
          }),
          h("rect", { x: x(now) - 14, y: top - 16, width: 28, height: 12, fill: "var(--color-signal)" }),
          h(
            "text",
            { x: x(now), y: top - 7, "text-anchor": "middle", class: "label fill-on-signal text-[9px]" },
            "Now",
          ),
        ),
    ),
    tip:
      hr && pointer
        ? {
            x: Math.max(labelW, pointer.x),
            y: yOf(hover!) - 30,
            flip: pointer.x > width * 0.6,
            title: hr.label,
            rows: [{ label: `${format(hr.start)} – ${format(hr.end)}`, value: STATUS_META[hr.status].label }],
          }
        : undefined,
    table: {
      caption: label,
      head: ["Item", "Start", "End", "Status"],
      rows: rows.map((r) => [r.label, format(r.start), format(r.end), STATUS_META[r.status].label]),
    },
  };
};
