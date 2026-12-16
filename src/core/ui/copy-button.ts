import { cn } from "../cn";
import { TONE_TEXT, type Status } from "../status";
import { h, type VNode } from "../vnode";
import { BUTTON_CONTENT_CLASS, type ButtonOptions } from "./button";
import { icon } from "./icon";
import { statusGlyph } from "./status-lamp";

/** Where a copy button is, in the status vocabulary: ready, just copied (`done`, for `COPY_CONFIRM_MS`), or failed (until the next press). */
export type CopyState = Extract<Status, "idle" | "done" | "failed">;

/** How long "Copied" stays before the button reads as ready again. */
export const COPY_CONFIRM_MS = 2000;

export interface CopyButtonOptions extends Omit<ButtonOptions, "pending"> {
  /** What a press puts on the clipboard. */
  text: string;
  /** What the button says while ready. Default "Copy". With `size` `icon` or `icon-sm` it is the accessible name. */
  label?: string;
}

/** What the button says in each state: the label while ready, "Copied", "Copy failed". */
export function copyWords(state: CopyState, label = "Copy"): string {
  return state === "done" ? "Copied" : state === "failed" ? "Copy failed" : label;
}

/** What the button's live region says: nothing while ready, so only a change is announced. */
export function copyAnnouncement(state: CopyState): string {
  return state === "idle" ? "" : copyWords(state);
}

/**
 * The inside of a copy button: a copy icon while ready, the `done` glyph once copied, the `failed` glyph after a
 * failure, then the words. With `iconOnly` (the square sizes) the words are left to the button's `aria-label`.
 */
export function copyButtonContent({
  state,
  label,
  iconOnly = false,
}: {
  state: CopyState;
  label?: string;
  iconOnly?: boolean;
}): VNode {
  const glyph =
    state === "idle"
      ? icon({ name: "copy" })
      : h(
          "svg",
          {
            key: state,
            viewBox: "0 0 12 12",
            width: 12,
            height: 12,
            "aria-hidden": "true",
            // the glyph lands: a change, so it may move
            class: cn("shrink-0 animate-enter", state === "done" ? TONE_TEXT.ok : TONE_TEXT.fail),
          },
          statusGlyph(state),
        );
  return h(
    "span",
    { "data-part": "content", class: BUTTON_CONTENT_CLASS },
    glyph,
    !iconOnly && h("span", { key: "words", "data-part": "label" }, copyWords(state, label)),
  );
}

export interface Copier {
  /** Write `text` to the clipboard, then report "done" (back to "idle" after the delay) or "failed". */
  copy(text: string): Promise<void>;
  /** Stop the timer and ignore a write still in flight. Call when the button goes away. */
  dispose(): void;
}

/**
 * The copy button's controller: writes to the clipboard and reports each state to `onChange`. "Copied" lasts
 * `ms` (default `COPY_CONFIRM_MS`); "Copy failed" stays until the next press. A press while one is still showing
 * starts over. `write` defaults to `navigator.clipboard.writeText`; a missing clipboard (an insecure page) is a failure.
 */
export function createCopy(
  onChange: (state: CopyState) => void,
  { write, ms = COPY_CONFIRM_MS }: { write?: (text: string) => Promise<void>; ms?: number } = {},
): Copier {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let press = 0;
  let gone = false;
  const writeText = write ?? ((text: string) => navigator.clipboard.writeText(text));
  return {
    async copy(text) {
      const mine = ++press;
      clearTimeout(timer);
      let ok = true;
      try {
        await writeText(text);
      } catch {
        ok = false;
      }
      if (gone || mine !== press) return;
      onChange(ok ? "done" : "failed");
      if (ok) timer = setTimeout(() => !gone && onChange("idle"), ms);
    },
    dispose() {
      gone = true;
      clearTimeout(timer);
    },
  };
}
