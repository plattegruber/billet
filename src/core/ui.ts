/**
 * 2D components, framework-free. Two kinds of export:
 *  - view functions (`statusLamp`, `meter`, `pipeline` …) return a VNode for components that are data in, markup out;
 *  - class recipes (`buttonClass`, `panelClass` …) for components that take children or events, whose few lines
 *    of markup live in each shell.
 */
import { cn } from "./cn";
import { STATUS_META, TONE_TEXT, type Status, type Tone } from "./status";
import { h, type VNode } from "./vnode";

/* ── Button ──────────────────────────────────────────────────────────────── */

export interface ButtonOptions {
  /** `primary` = the one action that moves work forward. Use at most one per view. */
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  /** Shows a moving hatch (work in progress) and blocks presses. */
  pending?: boolean;
  class?: string;
}

const BUTTON_VARIANT = {
  primary: "bg-signal text-on-signal border-ink shadow-plate",
  secondary: "bg-surface text-ink border-ink shadow-plate",
  danger: "bg-surface text-fail border-fail shadow-[2px_2px_0_0_var(--color-fail)]",
  ghost: "bg-transparent text-ink border-transparent enabled:hover:border-line enabled:hover:bg-surface",
} as const;
const BUTTON_SIZE = { sm: "h-7 px-2.5 text-xs gap-1.5", md: "h-9 px-3.5 text-sm gap-2" } as const;

/** Classes for a native `<button>`. A plate you press: the hard shadow is its travel and compresses on press. */
export function buttonClass({ variant = "secondary", size = "md", pending, class: className }: ButtonOptions = {}) {
  return cn(
    "relative inline-flex cursor-default select-none items-center justify-center overflow-hidden rounded-sm border font-medium whitespace-nowrap",
    "transition-[transform,box-shadow,background-color] duration-100 ease-snap outline-none",
    "focus-visible:focus-ring disabled:opacity-45 disabled:shadow-none",
    variant !== "ghost" && !pending && "enabled:active:translate-x-0.5 enabled:active:translate-y-0.5 enabled:active:shadow-none",
    variant !== "ghost" && !pending && "enabled:hover:not-active:-translate-x-px enabled:hover:not-active:-translate-y-px enabled:hover:not-active:shadow-[3px_3px_0_0_var(--color-ink)]",
    BUTTON_VARIANT[variant],
    BUTTON_SIZE[size],
    className,
  );
}
/** The moving-hatch overlay shown inside a pending button. */
export const BUTTON_PENDING_CLASS = "tx-belt absolute inset-0 opacity-35";
export const BUTTON_CONTENT_CLASS = "relative inline-flex items-center gap-[inherit]";

/* ── Badge · Kbd · Texture ───────────────────────────────────────────────── */

export interface BadgeOptions {
  tone?: Tone;
  /** `outline` for metadata, `solid` for counts that need attention, `hatch` for provisional values. */
  variant?: "outline" | "solid" | "hatch";
  class?: string;
}

/** Classes for a small metadata tag: branch names, model ids, counts. Wrap the text in `badgeTextClass`. */
export function badgeClass({ tone = "neutral", variant = "outline", class: className }: BadgeOptions = {}) {
  return cn(
    "label inline-flex h-5 items-center rounded-xs border border-current whitespace-nowrap",
    TONE_TEXT[tone],
    variant === "solid" && "bg-current",
    variant === "hatch" && "tx-hatch",
    className,
  );
}
export function badgeTextClass(variant: BadgeOptions["variant"] = "outline") {
  return cn("inline-flex items-center gap-1 px-1.5", variant === "solid" ? "text-surface" : "text-ink");
}

/** Classes for a keyboard key. */
export const KBD_CLASS =
  "num inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-b-2 border-ink-3 bg-surface px-1 text-[11px] text-ink-2";

export type TextureKind = "hatch" | "hatch-dense" | "cross" | "dots" | "grid";
const TEXTURE_CLASS: Record<TextureKind, string> = {
  hatch: "tx-hatch",
  "hatch-dense": "tx-hatch-dense",
  cross: "tx-cross",
  dots: "tx-dots",
  grid: "tx-grid",
};
/** Classes for a textured fill (legend swatch, empty state). hatch = in progress · cross = scrap · dots = waiting. */
export function textureClass(kind: TextureKind, tone: Tone = "neutral", className?: string) {
  return cn(TEXTURE_CLASS[kind], TONE_TEXT[tone], className);
}

/* ── Panel ───────────────────────────────────────────────────────────────── */

/** Classes for the parts of a Panel: a hairline sheet with registration ticks in the corners. */
export const PANEL = {
  root: (grain?: boolean, className?: string) => cn("relative min-w-0 rounded-sm border border-line bg-surface", grain && "tx-grain", className),
  header: "relative z-1 flex min-h-10 items-center gap-2 border-b border-line px-3.5 py-2",
  code: "num text-[11px] text-ink-3",
  title: "label text-ink",
  actions: "ml-auto flex items-center gap-2",
  body: (flush?: boolean) => cn("relative z-1", !flush && "p-3.5"),
  ticks: [
    "pointer-events-none absolute size-2 border-ink -top-px -left-px border-t border-l",
    "pointer-events-none absolute size-2 border-ink -top-px -right-px border-t border-r",
    "pointer-events-none absolute size-2 border-ink -bottom-px -left-px border-b border-l",
    "pointer-events-none absolute size-2 border-ink -right-px -bottom-px border-r border-b",
  ],
};

/* ── Switch · Tabs · Tooltip ─────────────────────────────────────────────── */

/** Classes for a breaker switch built on `<label><input type="checkbox" role="switch">`. */
export const SWITCH = {
  root: (className?: string) => cn("group inline-flex cursor-default items-center gap-2 text-sm text-ink has-disabled:opacity-45", className),
  input: "peer sr-only",
  track:
    "tx-hatch relative h-5 w-9 shrink-0 rounded-xs border border-ink bg-sunk text-ink-3 transition-colors duration-150 peer-checked:bg-signal peer-checked:bg-none peer-focus-visible:focus-ring peer-checked:*:translate-x-4 group-active:*:scale-x-125",
  handle: "absolute top-0.5 left-0.5 size-3.5 rounded-xs border border-ink bg-surface transition-transform duration-200 ease-settle",
};

/** Classes for tabs. The selected tab carries `data-selected`; its marker grows from the centre. */
export const TABS = {
  root: (className?: string) => cn("flex flex-col", className),
  list: (className?: string) => cn("flex gap-0 border-b border-line", className),
  tab: (className?: string) =>
    cn(
      "label group relative -mb-px cursor-default px-3 py-2.5 text-ink-3 outline-none transition-colors duration-150",
      "hover:text-ink data-selected:text-ink focus-visible:focus-ring data-focus-visible:focus-ring disabled:opacity-40 data-disabled:opacity-40",
      className,
    ),
  marker: "absolute inset-x-2 bottom-0 h-0.5 origin-center scale-x-0 bg-signal transition-transform duration-200 ease-snap group-data-selected:scale-x-100",
  panel: (className?: string) => cn("pt-3.5 outline-none focus-visible:focus-ring", className),
};

/** Roving-focus arithmetic for a tab list: which index a key press moves to (or null to ignore the key). */
export function nextTabIndex(key: string, current: number, count: number) {
  if (key === "ArrowRight") return (current + 1) % count;
  if (key === "ArrowLeft") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** Classes for the tooltip bubble: ink-on-paper inverted so it reads as an annotation. */
export const TOOLTIP_CLASS = "max-w-64 rounded-xs bg-ink px-2 py-1 text-xs text-paper";

/* ── StatusLamp ──────────────────────────────────────────────────────────── */

/** The bare glyph for a status, drawn for a 12×12 viewBox in `currentColor`. Each state has its own shape. */
export function statusGlyph(status: Status): VNode[] {
  const s = { fill: "none", stroke: "currentColor", "stroke-width": 1.5 };
  switch (status) {
    case "idle":
      return [h("circle", { cx: 6, cy: 6, r: 4.25, ...s })];
    case "queued":
      return [h("circle", { cx: 6, cy: 6, r: 4.25, ...s, "stroke-dasharray": "2 2.45" })];
    case "running":
      return [h("circle", { cx: 6, cy: 6, r: 5, fill: "currentColor" })];
    case "blocked":
      return [h("path", { d: "M6 0.8 11.2 6 6 11.2 0.8 6Z", fill: "currentColor" })];
    case "failed":
      return [h("path", { d: "M2 2 10 10M10 2 2 10", ...s, "stroke-width": 2 })];
    case "done":
      return [
        h("rect", { x: 0.75, y: 0.75, width: 10.5, height: 10.5, rx: 1, fill: "currentColor" }),
        h("path", { d: "M3.2 6.2 5.2 8.2 8.9 4", fill: "none", stroke: "var(--color-surface)", "stroke-width": 1.6 }),
      ];
  }
}

export interface StatusLampProps {
  status: Status;
  /** Show the status name next to the lamp. Default true; when false it is still read by screen readers. */
  showLabel?: boolean;
  /** Override the visible text, e.g. "Running · 3m". */
  label?: string;
  size?: "sm" | "md";
  class?: string;
}

/** The status indicator. Shape and colour both encode the state, and only `running` moves. */
export function statusLamp({ status, showLabel = true, label, size = "md", class: className }: StatusLampProps): VNode {
  const meta = STATUS_META[status];
  const px = size === "sm" ? 10 : 12;
  return h(
    "span",
    { class: cn("inline-flex items-center gap-1.5", TONE_TEXT[meta.tone], className) },
    h(
      "span",
      { class: "relative inline-flex shrink-0", style: { width: `${px}px`, height: `${px}px` } },
      meta.active && h("span", { "aria-hidden": "true", class: "absolute inset-0 animate-lamp rounded-full bg-current" }),
      h("svg", { viewBox: "0 0 12 12", width: px, height: px, "aria-hidden": "true", class: "relative" }, statusGlyph(status)),
    ),
    showLabel ? h("span", { class: "label text-ink" }, label ?? meta.label) : h("span", { class: "sr-only" }, meta.label),
  );
}

/* ── NumberTicker · Stat ─────────────────────────────────────────────────── */

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export interface NumberTickerProps {
  /** The already-formatted value, e.g. "1,284" or "93.4%". Digits roll; other characters stay put. */
  value: string;
  class?: string;
}

/** A mechanical counter: each digit is a wheel that rolls to its new position when the value changes. */
export function numberTicker({ value, class: className }: NumberTickerProps): VNode {
  const chars = value.split("");
  return h(
    "span",
    { class: cn("num inline-flex whitespace-pre", className) },
    h("span", { class: "sr-only" }, value),
    h(
      "span",
      { "aria-hidden": "true", class: "inline-flex" },
      chars.map((ch, i) => {
        // Keyed from the right so "99" → "100" keeps the low digits' wheels mounted.
        const key = `${chars.length - i}`;
        const digit = DIGITS.indexOf(ch);
        if (digit === -1) return h("span", { key: `${key}c` }, ch);
        return h(
          "span",
          { key, class: "inline-block h-[1lh] overflow-hidden" },
          h(
            "span",
            { class: "flex flex-col transition-transform duration-500 ease-snap", style: { transform: `translateY(-${digit}lh)` } },
            DIGITS.map((d) => h("span", { class: "h-[1lh]" }, d)),
          ),
        );
      }),
    ),
  );
}

export interface StatOptions {
  label: string;
  /** Formatted value. Digits animate when it changes. */
  value: string;
  unit?: string;
  /** Signed change vs the comparison period, as a ratio: 0.12 = +12%. */
  delta?: number;
  /** Set when a *decrease* is the good direction (cycle time, cost, failures). */
  lowerIsBetter?: boolean;
  class?: string;
}

/** The label, rolling value, unit and direction-of-travel row of a Stat. Shells append a slot (e.g. a sparkline) after it. */
export function statHead({ label, value, unit, delta, lowerIsBetter }: StatOptions): VNode[] {
  const good = delta === undefined || delta === 0 ? null : delta > 0 !== !!lowerIsBetter;
  return [
    h("div", { class: "label text-ink-3" }, label),
    h(
      "div",
      { class: "flex items-baseline gap-1.5" },
      numberTicker({ value, class: "text-3xl leading-9 font-medium text-ink" }),
      unit && h("span", { class: "label text-ink-3" }, unit),
      delta !== undefined &&
        h(
          "span",
          { class: cn("num ml-auto inline-flex items-center gap-0.5 text-xs", good === null ? "text-ink-3" : good ? "text-ok" : "text-fail") },
          h(
            "svg",
            { viewBox: "0 0 8 8", "aria-hidden": "true", class: cn("size-2 transition-transform duration-300 ease-settle", delta < 0 && "rotate-180") },
            delta === 0 ? h("path", { d: "M0 4h8", stroke: "currentColor", "stroke-width": 1.5 }) : h("path", { d: "M4 0.5 8 7.5H0Z", fill: "currentColor" }),
          ),
          `${Math.abs(delta * 100).toFixed(1)}%`,
          h("span", { class: "sr-only" }, delta > 0 ? "increase" : delta < 0 ? "decrease" : "no change"),
        ),
    ),
  ];
}
export const statClass = (className?: string) => cn("flex min-w-0 flex-col gap-1", className);

/* ── Meter ───────────────────────────────────────────────────────────────── */

export interface MeterProps {
  /** 0–1. */
  value: number;
  /** Visible label on the left. */
  label?: string;
  /** Text at the right of the label row, e.g. "42 / 60". Defaults to a percentage. */
  valueLabel?: string;
  /** Accessible name when there is no visible `label`. */
  ariaLabel?: string;
  tone?: Tone;
  /** Work is in flight: the filled part gets a moving hatch. */
  active?: boolean;
  /** 0–1 position of a target/limit tick. */
  target?: number;
  size?: "sm" | "md";
  class?: string;
}

/** A level gauge for progress, budget and capacity. Solid = settled, moving hatch = still changing. */
export function meter({ value, label, valueLabel, ariaLabel, tone = "signal", active, target, size = "md", class: className }: MeterProps): VNode {
  const v = Math.min(1, Math.max(0, value));
  return h(
    "div",
    { class: cn("flex flex-col gap-1", className) },
    (label || valueLabel !== undefined) &&
      h(
        "div",
        { class: "flex items-baseline justify-between gap-2" },
        h("span", { class: "label text-ink-2" }, label),
        h("span", { class: "num text-xs text-ink-2" }, valueLabel ?? `${Math.round(v * 100)}%`),
      ),
    h(
      "div",
      {
        role: "meter",
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-valuenow": Math.round(v * 100),
        "aria-label": ariaLabel ?? label,
        class: cn("relative rounded-xs border border-ink bg-sunk", size === "sm" ? "h-2" : "h-3", TONE_TEXT[tone]),
      },
      h(
        "div",
        { class: "absolute inset-y-0 left-0 bg-current transition-[width] duration-500 ease-snap", style: { width: `${v * 100}%` } },
        active && h("div", { key: "belt", class: "tx-belt absolute inset-0 text-surface opacity-60" }),
        v > 0 && v < 1 && h("div", { key: "edge", class: "absolute inset-y-0 -right-px w-px bg-ink" }),
      ),
      target !== undefined && h("div", { "aria-hidden": "true", class: "absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-ink", style: { left: `${target * 100}%` } }),
    ),
  );
}

/* ── Pipeline ────────────────────────────────────────────────────────────── */

export interface PipelineStage {
  id: string;
  label: string;
  status: Status;
  /** Secondary line: duration, count, agent name. */
  detail?: string;
}

export interface PipelineProps {
  stages: PipelineStage[];
  size?: "sm" | "md";
  class?: string;
}

/**
 * The stations a unit of work passes through, left to right.
 * The link *into* a running stage flows; links behind finished stages are solid; the rest are dotted.
 */
export function pipeline({ stages, size = "md", class: className }: PipelineProps): VNode {
  return h(
    "ol",
    { class: cn("flex w-full items-start", className) },
    stages.map((stage, i) => {
      const meta = STATUS_META[stage.status];
      const prev = stages[i - 1];
      const link = meta.active ? "flowing" : prev?.status === "done" && stage.status !== "idle" && stage.status !== "queued" ? "solid" : "pending";
      return h(
        "li",
        { key: stage.id, class: cn("flex min-w-0 items-start", i > 0 && "flex-1"), "aria-current": meta.active ? "step" : undefined },
        i > 0 &&
          h(
            "span",
            { "aria-hidden": "true", class: cn("mx-1.5 flex min-w-4 flex-1 items-center", size === "sm" ? "h-6" : "h-8") },
            link === "solid" && h("span", { key: "s", class: "h-px w-full bg-ink" }),
            link === "pending" && h("span", { key: "p", class: "h-px w-full bg-[linear-gradient(90deg,var(--color-ink-3)_0_2px,transparent_2px_6px)] bg-size-[6px_1px]" }),
            link === "flowing" &&
              h("span", {
                key: "f",
                class: "h-0.5 w-full animate-belt bg-[linear-gradient(90deg,var(--color-signal)_0_6px,transparent_6px_12px)] bg-size-[12px_2px]",
                style: { "--bl-belt-shift": "12px" },
              }),
          ),
        h(
          "div",
          { class: "flex min-w-0 flex-col items-start gap-1.5" },
          h(
            "span",
            {
              class: cn(
                "relative inline-flex items-center justify-center rounded-xs border bg-surface transition-colors duration-200",
                size === "sm" ? "size-6" : "size-8",
                stage.status === "idle" ? "border-line" : "border-current",
                TONE_TEXT[meta.tone],
              ),
            },
            meta.active && h("span", { "aria-hidden": "true", class: "absolute -inset-1 animate-lamp rounded-xs border border-current" }),
            h("svg", { viewBox: "0 0 12 12", "aria-hidden": "true", class: size === "sm" ? "size-2.5" : "size-3" }, statusGlyph(stage.status)),
          ),
          h(
            "span",
            { class: "flex min-w-0 flex-col pr-2" },
            h("span", { class: cn("label truncate", stage.status === "idle" ? "text-ink-3" : "text-ink") }, stage.label),
            size === "md" && h("span", { class: "num truncate text-[11px] text-ink-3" }, stage.detail ?? meta.label),
            h("span", { class: "sr-only" }, meta.label),
          ),
        ),
      );
    }),
  );
}

/* ── Stamp ───────────────────────────────────────────────────────────────── */

export type Verdict = "pass" | "fail" | "rework" | "hold";

const VERDICT: Record<Verdict, { text: string; tone: Tone; tilt: string }> = {
  pass: { text: "Passed", tone: "ok", tilt: "-6deg" },
  fail: { text: "Rejected", tone: "fail", tilt: "5deg" },
  rework: { text: "Rework", tone: "warn", tilt: "-3deg" },
  hold: { text: "On hold", tone: "info", tilt: "4deg" },
};

export interface StampProps {
  verdict: Verdict;
  /** Small line under the verdict: who/what made the call, e.g. "QA-2 · 14:02". */
  by?: string;
  /** Skip the landing animation (for stamps that were already there when the view opened). */
  settled?: boolean;
  class?: string;
}

/**
 * The result of a quality gate, inked onto the work. It lands once, with weight, when it mounts —
 * remount it (a new `key`) when a new decision is made.
 */
export function stamp({ verdict, by, settled, class: className }: StampProps): VNode {
  const v = VERDICT[verdict];
  return h(
    "span",
    {
      class: cn(
        "inline-flex flex-col items-center rounded-sm border-2 border-current px-2.5 py-1 outline-1 outline-offset-2 outline-current",
        "mask-[radial-gradient(circle_at_30%_40%,#000_55%,rgba(0,0,0,.72)_100%)]",
        settled ? "" : "animate-stamp",
        TONE_TEXT[v.tone],
        className,
      ),
      style: settled ? { rotate: v.tilt } : { "--bl-stamp-tilt": v.tilt },
    },
    h("span", { class: "font-label text-base leading-5 font-bold tracking-[0.14em] uppercase" }, v.text),
    by && h("span", { class: "num text-[10px] leading-3 opacity-80" }, by),
  );
}

/* ── AgentCard ───────────────────────────────────────────────────────────── */

export interface AgentCardProps {
  /** Unique name; also seeds the identity plate. */
  name: string;
  /** What this worker does: "Implementer", "Reviewer", a model id. */
  role?: string;
  status: Status;
  /** What it is doing right now, in one line. */
  task?: string;
  /** 0–1 progress on the current task. Omit when unknown. */
  progress?: number;
  /** Up to ~3 small facts for the footer: tokens, cost, elapsed. */
  meta?: { label: string; value: string }[];
  class?: string;
}

/** A 4×4 punched plate derived from a name, so workers are recognisable without avatars. */
export function identityPlate(seed: string, active: boolean, className?: string): VNode {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  const cells: VNode[] = [];
  for (let i = 0; i < 8; i++) {
    if (((hash >>> i) & 1) !== 1) continue;
    const x = i % 2, y = Math.floor(i / 2);
    // mirrored left/right so every plate is symmetric
    cells.push(h("rect", { x: x * 4, y: y * 4, width: 3.4, height: 3.4, fill: "currentColor" }), h("rect", { x: (3 - x) * 4, y: y * 4, width: 3.4, height: 3.4, fill: "currentColor" }));
  }
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true", class: cn("size-8 shrink-0 rounded-xs border border-ink bg-paper p-0.5", active ? "text-signal" : "text-ink", className) }, cells);
}

/** One worker (an agent, a runner, a human) and what it is doing. */
export function agentCard({ name, role, status, task, progress, meta, class: className }: AgentCardProps): VNode {
  const s = STATUS_META[status];
  return h(
    "article",
    {
      class: cn(
        "group relative flex flex-col gap-3 rounded-sm border bg-surface p-3 transition-[border-color,box-shadow,transform] duration-150 ease-snap",
        "hover:-translate-x-px hover:-translate-y-px hover:border-ink hover:shadow-plate",
        status === "failed" ? "border-fail" : status === "blocked" ? "border-warn" : "border-line",
        className,
      ),
    },
    h(
      "header",
      { class: "flex items-center gap-2.5" },
      identityPlate(name, s.active),
      h(
        "div",
        { class: "min-w-0 flex-1" },
        h("div", { class: "num truncate text-sm leading-5 font-medium text-ink" }, name),
        role && h("div", { class: "label truncate text-ink-3" }, role),
      ),
      statusLamp({ status }),
    ),
    h(
      "p",
      { class: cn("num line-clamp-2 min-h-8 text-xs leading-4", task ? "text-ink-2" : "text-ink-3") },
      task ?? "No task assigned",
      s.active && h("span", { "aria-hidden": "true", class: "ml-0.5 inline-block h-3 w-1.5 animate-blink bg-signal align-[-2px]" }),
    ),
    progress !== undefined && meter({ size: "sm", value: progress, tone: s.tone === "neutral" ? "info" : s.tone, active: s.active, ariaLabel: `${name} progress` }),
    meta &&
      meta.length > 0 &&
      h(
        "dl",
        { class: "flex gap-4 border-t border-line pt-2" },
        meta.map((m) => h("div", { key: m.label, class: "min-w-0" }, h("dt", { class: "label text-ink-3" }, m.label), h("dd", { class: "num truncate text-xs text-ink" }, m.value))),
      ),
  );
}

/* ── LogStream ───────────────────────────────────────────────────────────── */

export interface LogLine {
  id: string | number;
  /** Preformatted timestamp, e.g. "14:02:11". */
  time?: string;
  level?: "info" | "ok" | "warn" | "fail" | "tool";
  /** Who emitted it: agent or station name. */
  source?: string;
  text: string;
}

export interface LogStreamProps {
  lines: LogLine[];
  /** Still receiving output: shows a cursor on the last line. */
  live?: boolean;
  /** Give it a height, e.g. "h-56". */
  class?: string;
}

const LOG_LEVEL: Record<NonNullable<LogLine["level"]>, { mark: string; tone: Tone }> = {
  info: { mark: "·", tone: "neutral" },
  ok: { mark: "✓", tone: "ok" },
  warn: { mark: "!", tone: "warn" },
  fail: { mark: "✕", tone: "fail" },
  tool: { mark: "›", tone: "info" },
};

/** Classes for the scrolling log container (`role="log"`, focusable). */
export const logStreamClass = (className?: string) =>
  cn("num overflow-y-auto bg-sunk px-3 py-2 text-xs leading-5 text-ink-2 outline-none focus-visible:focus-ring", className);

/** The rows of a tailing log. The shell owns the scroll container and follows new output while pinned to the bottom. */
export function logStreamLines({ lines, live }: LogStreamProps): VNode[] {
  return lines.map((line, i) => {
    const lv = LOG_LEVEL[line.level ?? "info"];
    return h(
      "div",
      { key: String(line.id), class: "flex animate-enter gap-2" },
      line.time && h("span", { class: "shrink-0 text-ink-3" }, line.time),
      h("span", { class: cn("w-2 shrink-0 text-center font-semibold", TONE_TEXT[lv.tone]) }, lv.mark),
      line.source && h("span", { class: "shrink-0 text-ink" }, line.source),
      h(
        "span",
        { class: cn("min-w-0 break-words", line.level === "fail" && "text-fail", line.level === "tool" && "text-ink") },
        line.text,
        live && i === lines.length - 1 && h("span", { "aria-hidden": "true", class: "ml-1 inline-block h-3 w-1.5 animate-blink bg-signal align-[-2px]" }),
      ),
    );
  });
}

/** True when a scroll container is close enough to the bottom that it should keep following new lines. */
export function isPinnedToBottom(el: { scrollHeight: number; scrollTop: number; clientHeight: number }) {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 24;
}

/* ── WorkOrderList ───────────────────────────────────────────────────────── */

export interface WorkOrder {
  /** Short reference, e.g. "WO-1042" or "#381". */
  id: string;
  title: string;
  status: Status;
  /** The station it is at, e.g. "Review". */
  stage?: string;
  /** Preformatted age or duration, e.g. "4m 12s". */
  age?: string;
  /** Who holds it. */
  assignee?: string;
}

export interface WorkOrderListProps {
  items: WorkOrder[];
  /** Rows become buttons carrying `data-id`; the shell reports presses through its `onSelect`. */
  selectable?: boolean;
  selectedId?: string;
  class?: string;
}

/** The queue: units of work (tickets, PRs, tasks) and where each one is. */
export function workOrderList({ items, selectable, selectedId, class: className }: WorkOrderListProps): VNode {
  return h(
    "ul",
    { class: cn("divide-y divide-line", className) },
    items.map((item) => {
      const selected = item.id === selectedId;
      return h(
        "li",
        { key: item.id, class: "animate-enter" },
        h(
          selectable ? "button" : "div",
          {
            type: selectable ? "button" : undefined,
            "data-id": selectable ? item.id : undefined,
            "aria-pressed": selectable ? String(selected) : undefined,
            class: cn(
              "group relative flex w-full items-center gap-3 px-3.5 py-2 text-left outline-none",
              selectable && "cursor-default hover:bg-paper focus-visible:focus-ring",
              selected && "bg-paper",
            ),
          },
          // A marker slides in from the edge: "you are pointing at this one".
          h("span", {
            "aria-hidden": "true",
            class: cn(
              "absolute inset-y-0 left-0 w-0.5 origin-left bg-signal transition-transform duration-150 ease-snap",
              selected ? "scale-x-100" : "scale-x-0",
              selectable && "group-hover:scale-x-100",
            ),
          }),
          h("span", { class: "num w-16 shrink-0 text-xs text-ink-3" }, item.id),
          h("span", { class: "min-w-0 flex-1 truncate text-sm text-ink" }, item.title),
          item.assignee && h("span", { class: "num hidden shrink-0 text-xs text-ink-3 sm:inline" }, item.assignee),
          item.stage && h("span", { class: badgeClass({ class: "hidden shrink-0 sm:inline-flex" }) }, h("span", { class: badgeTextClass() }, item.stage)),
          statusLamp({ status: item.status, class: "w-20 shrink-0" }),
          item.age && h("span", { class: "num w-14 shrink-0 text-right text-xs text-ink-2" }, item.age),
        ),
      );
    }),
  );
}
