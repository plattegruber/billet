import { useEffect, useRef, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactElement, type ReactNode } from "react";
import {
  Focusable,
  Tab as AriaTab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  Tooltip as AriaTooltip,
  TooltipTrigger,
  type TabListProps,
  type TabPanelProps,
  type TabProps,
  type TabsProps,
} from "react-aria-components";
import {
  BUTTON_CONTENT_CLASS,
  BUTTON_PENDING_CLASS,
  KBD_CLASS,
  PANEL,
  SWITCH,
  TABS,
  TOOLTIP_CLASS,
  agentCard,
  attachBoard,
  board,
  badgeClass,
  badgeTextClass,
  buttonClass,
  cn,
  isPinnedToBottom,
  logStreamClass,
  logStreamLines,
  meter,
  numberTicker,
  pipeline,
  stamp,
  statClass,
  statHead,
  statusLamp,
  textureClass,
  workOrderList,
  type AgentCardProps as CoreAgentCardProps,
  type BadgeOptions,
  type BoardHandlers,
  type BoardProps as CoreBoardProps,
  type ButtonOptions,
  type LogStreamProps as CoreLogStreamProps,
  type MeterProps as CoreMeterProps,
  type NumberTickerProps as CoreNumberTickerProps,
  type PipelineProps as CorePipelineProps,
  type StampProps as CoreStampProps,
  type StatOptions,
  type StatusLampProps as CoreStatusLampProps,
  type TextureKind,
  type Tone,
  type WorkOrderListProps as CoreWorkOrderListProps,
} from "@/core";
import { render, type ReactProps } from "./view";

/* ── data in, markup out: straight from the core ─────────────────────────── */

export type StatusLampProps = ReactProps<CoreStatusLampProps>;
export const StatusLamp = ({ className, ...p }: StatusLampProps) => render(statusLamp({ ...p, class: className }));

export type NumberTickerProps = ReactProps<CoreNumberTickerProps>;
export const NumberTicker = ({ className, ...p }: NumberTickerProps) => render(numberTicker({ ...p, class: className }));

export type MeterProps = ReactProps<CoreMeterProps>;
export const Meter = ({ className, ...p }: MeterProps) => render(meter({ ...p, class: className }));

export type PipelineProps = ReactProps<CorePipelineProps>;
export const Pipeline = ({ className, ...p }: PipelineProps) => render(pipeline({ ...p, class: className }));

export type StampProps = ReactProps<CoreStampProps>;
export const Stamp = ({ className, ...p }: StampProps) => render(stamp({ ...p, class: className }));

export type AgentCardProps = ReactProps<CoreAgentCardProps>;
export const AgentCard = ({ className, ...p }: AgentCardProps) => render(agentCard({ ...p, class: className }));

/* ── children and events: a few lines of markup over core class recipes ──── */

export type ButtonProps = ReactProps<ButtonOptions> & ButtonHTMLAttributes<HTMLButtonElement>;
export function Button({ variant, size, pending, className, children, disabled, ...props }: ButtonProps) {
  return (
    <button type="button" {...props} disabled={disabled} aria-busy={pending || undefined} onClick={pending ? undefined : props.onClick} className={buttonClass({ variant, size, pending, class: className })}>
      {pending && <span aria-hidden className={BUTTON_PENDING_CLASS} />}
      <span className={BUTTON_CONTENT_CLASS}>{children}</span>
    </button>
  );
}

export type BadgeProps = ReactProps<BadgeOptions> & HTMLAttributes<HTMLSpanElement>;
export function Badge({ tone, variant, className, children, ...props }: BadgeProps) {
  return (
    <span {...props} className={badgeClass({ tone, variant, class: className })}>
      <span className={badgeTextClass(variant)}>{children}</span>
    </span>
  );
}

export function Kbd({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <kbd {...props} className={cn(KBD_CLASS, className)} />;
}

export interface TextureProps extends HTMLAttributes<HTMLDivElement> {
  kind: TextureKind;
  tone?: Tone;
}
export function Texture({ kind, tone, className, ...props }: TextureProps) {
  return <div aria-hidden {...props} className={textureClass(kind, tone, className)} />;
}

export interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Short uppercase heading. */
  title?: ReactNode;
  /** Drawing-sheet style reference shown before the title, e.g. "A-02". */
  code?: string;
  /** Right-aligned header slot for buttons, badges or a status lamp. */
  actions?: ReactNode;
  /** Remove body padding (for tables, logs and full-bleed charts). */
  flush?: boolean;
  /** Adds paper grain to the surface. */
  grain?: boolean;
}
export function Panel({ title, code, actions, flush, grain, className, children, ...props }: PanelProps) {
  return (
    <section {...props} className={PANEL.root(grain, className)}>
      {PANEL.ticks.map((c) => <span key={c} aria-hidden className={c} />)}
      {(title || actions) && (
        <header className={PANEL.header}>
          {code && <span className={PANEL.code}>{code}</span>}
          <h3 className={PANEL.title}>{title}</h3>
          <div className={PANEL.actions}>{actions}</div>
        </header>
      )}
      <div className={PANEL.body(flush)}>{children}</div>
    </section>
  );
}

export type StatProps = ReactProps<StatOptions> & { /** Slot under the value, typically a <Sparkline />. */ children?: ReactNode };
export function Stat({ className, children, ...p }: StatProps) {
  return (
    <div className={statClass(className)}>
      {render(statHead(p))}
      {children}
    </div>
  );
}

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onChange" | "checked"> {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
}
export function Switch({ className, children, onChange, ...props }: SwitchProps) {
  return (
    <label className={SWITCH.root(className)}>
      <input {...props} type="checkbox" role="switch" className={SWITCH.input} onChange={(e) => onChange?.(e.target.checked)} />
      <span className={SWITCH.track}><span className={SWITCH.handle} /></span>
      {children}
    </label>
  );
}

export type LogStreamProps = ReactProps<CoreLogStreamProps>;
export function LogStream({ lines, live, className }: LogStreamProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [lines]);
  return (
    <div ref={ref} role="log" aria-live="polite" tabIndex={0} className={logStreamClass(className)} onScroll={(e) => (pinned.current = isPinnedToBottom(e.currentTarget))}>
      {render(logStreamLines({ lines, live }))}
    </div>
  );
}

export type WorkOrderListProps = ReactProps<Omit<CoreWorkOrderListProps, "selectable">> & { /** Makes rows pressable. */ onSelect?: (id: string) => void };
export function WorkOrderList({ onSelect, className, ...p }: WorkOrderListProps) {
  return (
    <div
      onClick={(e) => {
        const id = (e.target as HTMLElement).closest<HTMLElement>("[data-id]")?.dataset.id;
        if (id && onSelect) onSelect(id);
      }}
    >
      {render(workOrderList({ ...p, selectable: !!onSelect, class: className }))}
    </div>
  );
}

export type BoardProps = ReactProps<CoreBoardProps> & BoardHandlers;
/** Kanban board. Apply `onMove` with the core's `moveCard` (or your own store) and pass the new `cards` back. */
export function Board({ onMove, onSelect, className, ...p }: BoardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const handlers = useRef<BoardHandlers>({});
  handlers.current = { onMove, onSelect };
  useEffect(() => attachBoard(ref.current!, { onMove: (...a) => handlers.current.onMove?.(...a), onSelect: (id) => handlers.current.onSelect?.(id) }), []);
  return <div ref={ref}>{render(board({ ...p, class: className }))}</div>;
}

/* ── behaviour from React Aria ───────────────────────────────────────────── */

type ClassName<P> = Omit<P, "className"> & { className?: string };

export const Tabs = ({ className, ...props }: ClassName<TabsProps>) => <AriaTabs {...props} className={TABS.root(className)} />;
export const TabList = <T extends object>({ className, ...props }: ClassName<TabListProps<T>>) => <AriaTabList {...props} className={TABS.list(className)} />;
export function Tab({ className, children, ...props }: ClassName<Omit<TabProps, "children">> & { children?: ReactNode }) {
  return (
    <AriaTab {...props} className={TABS.tab(className)}>
      {children}
      <span aria-hidden className={TABS.marker} />
    </AriaTab>
  );
}
export const TabPanel = ({ className, ...props }: ClassName<TabPanelProps>) => <AriaTabPanel {...props} className={TABS.panel(className)} />;

export interface TooltipProps {
  /** Tooltip text. */
  content: ReactNode;
  /** The trigger: a Billet `Button` or any DOM element. */
  children: ReactElement;
  delay?: number;
  className?: string;
}
export function Tooltip({ content, children, delay = 300, className }: TooltipProps) {
  return (
    <TooltipTrigger delay={delay} closeDelay={0}>
      <Focusable>{children as ReactElement<React.DOMAttributes<Element>, string>}</Focusable>
      <AriaTooltip offset={6} className={cn(TOOLTIP_CLASS, "data-entering:animate-enter", className)}>
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
