import { cn } from "../cn";
import { STATUS_META, TONE_TEXT, type Status } from "../status";
import { h, type VNode } from "../vnode";
import { statusGlyph } from "./status-lamp";

export interface Toast {
  id: string;
  title: string;
  detail?: string;
  /** Sets the glyph and edge colour. Default `done`. */
  status?: Status;
}

export interface ToastInput extends Omit<Toast, "id"> {
  /** Milliseconds before it leaves on its own. 0 keeps it until dismissed. Default 5000; failures default to 0. */
  timeout?: number;
}

export interface Toaster {
  /** The toasts currently showing, oldest first. A new array whenever it changes. */
  get: () => Toast[];
  push: (toast: ToastInput) => string;
  dismiss: (id: string) => void;
  /** Call `listener` whenever the list changes. Returns an unsubscribe function. */
  subscribe: (listener: () => void) => () => void;
}

/**
 * A framework-free store for notifications. Create one per app, call `push` from anywhere, render it with the
 * shell's `Toaster`. `max` (at least 1, default 4) is how many show at once; the oldest makes way.
 */
export function createToaster({ max = 4 }: { max?: number } = {}): Toaster {
  const limit = Math.max(1, Math.floor(max) || 1);
  let toasts: Toast[] = [];
  let n = 0;
  const listeners = new Set<() => void>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const set = (next: Toast[]) => {
    // whatever left the list, however it left, no longer needs its timer
    for (const [id, timer] of timers) {
      if (next.some((t) => t.id === id)) continue;
      clearTimeout(timer);
      timers.delete(id);
    }
    toasts = next;
    listeners.forEach((l) => l());
  };
  const dismiss = (id: string) => {
    if (toasts.some((t) => t.id === id)) set(toasts.filter((t) => t.id !== id));
  };
  return {
    get: () => toasts,
    dismiss,
    push: ({ timeout, ...toast }) => {
      const id = `t${++n}`;
      const ms = timeout ?? (toast.status === "failed" ? 0 : 5000);
      if (ms > 0)
        timers.set(
          id,
          setTimeout(() => dismiss(id), ms),
        );
      set([...toasts, { ...toast, id }].slice(-limit));
      return id;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export interface ToastListProps {
  toasts: Toast[];
  class?: string;
}

/** The stack of toasts. Each has a dismiss button carrying `data-dismiss`; the shell wires the click. */
export function toastList({ toasts, class: className }: ToastListProps): VNode {
  return h(
    "div",
    {
      role: "status",
      "aria-live": "polite",
      class: cn(
        "pointer-events-none fixed right-3 bottom-3 z-50 flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2",
        className,
      ),
    },
    toasts.map((t) => {
      const meta = STATUS_META[t.status ?? "done"];
      const tone = TONE_TEXT[meta.tone === "neutral" ? "info" : meta.tone];
      return h(
        "div",
        {
          key: t.id,
          class:
            "pointer-events-auto relative flex animate-enter items-start gap-2.5 rounded-sm border border-ink bg-surface py-2.5 pr-2 pl-3.5 shadow-plate",
        },
        h("span", { "aria-hidden": "true", class: cn("absolute inset-y-0 left-0 w-1 bg-current", tone) }),
        h(
          "svg",
          { viewBox: "0 0 12 12", "aria-hidden": "true", class: cn("mt-1 size-3 shrink-0", tone) },
          statusGlyph(t.status ?? "done"),
        ),
        h(
          "div",
          { class: "min-w-0 flex-1" },
          h(
            "div",
            { "data-part": "title", class: "text-sm leading-5 font-medium text-ink" },
            h("span", { class: "sr-only" }, `${meta.label}: `),
            t.title,
          ),
          t.detail &&
            h("div", { key: "detail", "data-part": "detail", class: "text-xs leading-5 text-ink-2" }, t.detail),
        ),
        h(
          "button",
          {
            type: "button",
            "data-dismiss": t.id,
            "aria-label": `Dismiss: ${t.title}`,
            class:
              "flex size-6 shrink-0 items-center justify-center rounded-xs text-ink-3 outline-none hover:bg-sunk hover:text-ink focus-visible:focus-ring",
          },
          h(
            "svg",
            { viewBox: "0 0 12 12", "aria-hidden": "true", class: "size-2.5" },
            h("path", { d: "M2 2 10 10M10 2 2 10", fill: "none", stroke: "currentColor", "stroke-width": 1.5 }),
          ),
        ),
      );
    }),
  );
}
