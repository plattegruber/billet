/**
 * The parts of a transcript that are text: a message from the reader or from the agent, a thought, and the pieces a
 * message can carry besides its words (an image, a link, a file). Everything that came from the agent is drawn as
 * text or through `markdown()`: there is no way to hand markup through.
 *
 * Size limits live here too. They are applied while drawing; the model keeps everything.
 */
import { cn } from "../cn";
import { formatNumber } from "../format";
import { badgeClass, badgeTextClass } from "../ui/badge";
import { buttonClass } from "../ui/button";
import { codeBlock } from "../ui/code-block";
import { cursor } from "../ui/cursor";
import { disclosure } from "../ui/disclosure";
import { icon } from "../ui/icon";
import { markdown, safeHref } from "../ui/markdown";
import { LINK_CLASS } from "../ui/prose";
import { h, type VInput, type VNode } from "../vnode";
import type { ChatMessage, ChatPart, ChatThought } from "./chat-model";

/* ── limits ── */

/** How much of one item is drawn before the rest waits behind its "Show all" button. Sizes are in UTF-16 code units. */
export const CHAT_LIMITS = {
  /** Rows of one diff. */
  diffRows: 400,
  /** Lines of text output, of a file's text and of raw data. */
  lines: 200,
  /** Size of text output and of a file's text. */
  bytes: 64 * 1024,
  /** A tool's text past this size is shown as written instead of being read as Markdown. */
  markdownBytes: 32 * 1024,
  /** Size of a tool's raw input or output once it is written out. */
  rawBytes: 16 * 1024,
  /** Locations listed for one tool. */
  locations: 50,
} as const;

export interface ClampOptions {
  /** Most lines kept. */
  lines: number;
  /** Most text kept, in UTF-16 code units (one per ASCII character). */
  bytes: number;
  /** Which end is kept: the `end` for output that grows (default), the `start` for a file. */
  keep?: "start" | "end";
}

export interface Clamped {
  /** What is left to show. The text itself when nothing was left out. */
  text: string;
  /** Lines left out, counting a line that is shown only in part. 0: the text is whole. */
  hidden: number;
}

/** How many line ends lie in `text` between `from` and `to`. */
function lineEnds(text: string, from: number, to: number): number {
  let count = 0;
  for (let at = text.indexOf("\n", from); at >= 0 && at < to; at = text.indexOf("\n", at + 1)) count++;
  return count;
}

const limit = (value: number) => (Number.isFinite(value) ? Math.max(1, Math.floor(value)) : Infinity);
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/**
 * Pure helper: the end (or the start) of a text that fits in `lines` lines and `bytes` of text. The cut falls between
 * lines unless that would give up more than half of what fits (one very long line): then it falls inside the line,
 * never through a character. A final line end does not count as another line. `hidden` says how many lines the
 * reader is not seeing in full.
 */
export function clampLines(text: string, { lines, bytes, keep = "end" }: ClampOptions): Clamped {
  if (typeof text !== "string" || text === "") return { text: "", hidden: 0 };
  const maxLines = limit(lines),
    maxBytes = limit(bytes);
  const end = text.endsWith("\n") ? text.length - 1 : text.length;
  // set when the cut falls inside a line: that line is shown in part
  let inside = false;
  if (keep === "start") {
    // `to`: where the last line kept ends
    let to = end;
    for (let n = 0, at = -1; ; n++) {
      at = text.indexOf("\n", at + 1);
      if (at < 0 || at >= end) break;
      if (n === maxLines - 1) {
        to = at;
        break;
      }
    }
    if (to > maxBytes) {
      to = maxBytes;
      if (text[to] !== "\n") {
        const before = text.lastIndexOf("\n", to - 1);
        inside = before < maxBytes / 2;
        if (!inside) to = before;
        else if (isLowSurrogate(text.charCodeAt(to))) to--;
      }
    }
    if (to >= end) return { text, hidden: 0 };
    return { text: text.slice(0, to), hidden: lineEnds(text, to, end) + (inside ? 1 : 0) };
  }
  // `from`: where the first line kept starts
  let from = 0;
  for (let n = 0, at = end; at > 0; n++) {
    at = text.lastIndexOf("\n", at - 1);
    if (at < 0) break;
    if (n === maxLines - 1) {
      from = at + 1;
      break;
    }
  }
  if (end - from > maxBytes) {
    from = end - maxBytes;
    if (text[from - 1] !== "\n") {
      const after = text.indexOf("\n", from);
      inside = after < 0 || end - (after + 1) < maxBytes / 2;
      if (!inside) from = after + 1;
      else if (isLowSurrogate(text.charCodeAt(from))) from++;
    }
  }
  if (from <= 0) return { text, hidden: 0 };
  return { text: text.slice(from, end), hidden: lineEnds(text, 0, from) + (inside ? 1 : 0) };
}

/** "1 more line", "9,600 more lines": how a limit says what it left out. */
export function linesLabel(count: number, word: "more" | "earlier" = "more"): string {
  return `${formatNumber(count)} ${word} ${count === 1 ? "line" : "lines"}`;
}

export interface ChatMoreProps {
  /** The id of the item whose limits the button lifts: it is the button's `data-expand`. */
  id: string;
  /** What was left out: "9,600 more lines". */
  label: string;
  /** A second, quieter fact, for example the size of the whole. */
  detail?: string;
  class?: string;
}

/**
 * The row that stands in for what a limit left out: how much, and a "Show all" button carrying `data-expand=<id>`.
 * A controller (`attachChat`) reports the press; the shell then draws the item again with `expanded`.
 */
export function chatMore({ id, label, detail, class: className }: ChatMoreProps): VNode {
  return h(
    "div",
    { "data-part": "more", class: cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1", className) },
    h("span", { class: "num text-xs text-ink-2" }, label),
    detail && h("span", { key: "detail", class: "num text-xs text-ink-3" }, detail),
    h(
      "button",
      {
        type: "button",
        "data-expand": id,
        class: buttonClass({ variant: "ghost", size: "sm", class: "border-line" }),
      },
      "Show all",
      h("span", { class: "sr-only" }, `: ${label}`),
    ),
  );
}

/* ── the pieces of a message ── */

const keyed = (node: VNode, key: string): VNode => ({ ...node, key });

/**
 * Text from the model as text. A transcript restored from storage is only checked item by item, so a field can hold
 * anything: what is not text is drawn as nothing, never handed on as a child a renderer cannot take.
 */
const words = (value: unknown): string =>
  typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "";

/** A word on a badge, for what cannot be shown. It is cut short on one line and never widens its column. */
function tag(label: string, className?: string): VNode {
  return h(
    "span",
    { class: cn(badgeClass(), "max-w-full min-w-0 self-start", className) },
    h("span", { class: cn(badgeTextClass(), "block truncate") }, label),
  );
}

/** One row of mono text behind a small icon: a file name, a link. */
const FACT = "num flex min-w-0 items-start gap-2 text-xs leading-5";

export interface ChatPartProps {
  /** An image, a link, a file, or a word for something that cannot be shown. A `text` part is drawn as written. */
  part: ChatPart;
  /** The id of the item the part belongs to: what the "Show all" button of a long file reports. */
  id: string;
  /** Lift the size limits. */
  expanded?: boolean;
  class?: string;
}

/**
 * One piece of a message or of a tool's output. Text is drawn exactly as written (for Markdown, call `markdown()`).
 * A link is a link only where a link may go (`safeHref`); anything else is shown as its name. A file with text opens
 * to show it, the first 200 lines until `expanded`. Nothing is left without a name: a link falls back to its
 * address, a file to "File", an image with nothing to load to its words on a badge.
 */
export function chatPart({ part, id, expanded, class: className }: ChatPartProps): VNode {
  switch (part.type) {
    case "text":
      // each line takes its direction from its own first letter, so right-to-left text starts at the right
      return h(
        "div",
        { class: cn("min-w-0 [unicode-bidi:plaintext] break-words whitespace-pre-wrap", className) },
        words(part.text),
      );
    case "image": {
      const src = words(part.src).trim();
      const alt = words(part.alt).trim() || "Image";
      // nothing to load: an `<img>` without a source would fetch the page itself
      if (src === "") return tag(alt, className);
      return h("img", {
        src,
        alt,
        loading: "lazy",
        class: cn("max-h-64 max-w-full self-start rounded-sm border border-line", className),
      });
    }
    case "link": {
      const target = words(part.href).trim();
      const href = target === "" ? null : safeHref(target);
      // a link is never without a name: its address stands in, then a word
      const label = h("span", { class: "min-w-0 break-words" }, words(part.label).trim() || target || "Link");
      return h(
        "div",
        { class: cn("flex min-w-0 flex-wrap items-start gap-x-2", className) },
        href
          ? h(
              "a",
              {
                key: "link",
                href,
                rel: "noreferrer",
                // only a link that leaves the app opens beside it (`//host/…` names another site too)
                target: /^(?:https?:|\/\/)/i.test(href) ? "_blank" : undefined,
                class: cn(FACT, LINK_CLASS),
              },
              icon({ name: "external", class: "mt-1 text-ink-3" }),
              label,
            )
          : h("span", { key: "name", class: cn(FACT, "text-ink-2") }, icon({ name: "file", class: "mt-1" }), label),
        words(part.detail) !== "" &&
          h("span", { key: "detail", class: "min-w-0 text-xs leading-5 break-words text-ink-3" }, words(part.detail)),
      );
    }
    case "file": {
      const title = words(part.name).trim() || "File";
      const name = h("span", { class: "min-w-0 break-words" }, title);
      if (typeof part.text !== "string" || part.text === "")
        return h(
          "div",
          { class: cn(FACT, "text-ink-2", className) },
          icon({ name: "file", class: "mt-1 text-ink-3" }),
          name,
        );
      const shown = expanded
        ? { text: part.text, hidden: 0 }
        : clampLines(part.text, { lines: CHAT_LIMITS.lines, bytes: CHAT_LIMITS.bytes, keep: "start" });
      return disclosure(
        // the chevron stands where the icon of a file without text does, so a column of attachments lines up
        { summary: h("span", { class: cn(FACT, "text-ink-2") }, name), class: className },
        h(
          "div",
          { class: "flex min-w-0 flex-col gap-2" },
          codeBlock({ code: shown.text, label: title, copy: shown.hidden === 0 }),
          shown.hidden > 0 && keyed(chatMore({ id, label: linesLabel(shown.hidden) }), "more"),
        ),
      );
    }
    default:
      return tag(words((part as { label?: unknown }).label).trim() || "Unsupported content", className);
  }
}

/* ── message ── */

const DROPPED_EDGE = "absolute inset-y-0 left-0 w-1 tx-cross text-ink-3";

/** The crossed edge of something the agent refused to keep (cross = rejected). Its parent must be `relative`. */
export function droppedEdge(): VNode {
  return h("span", { key: "edge", "aria-hidden": "true", class: DROPPED_EDGE });
}

export interface ChatMessageProps {
  message: ChatMessage;
  /** Heading level a `#` heading in the agent's Markdown gets. Default 3. */
  level?: number;
  /** Lift the size limits on attached files. */
  expanded?: boolean;
  class?: string;
}

/**
 * One message. The reader's own is a sunk block captioned "You" with the text exactly as typed (never Markdown). The
 * agent's has no box: its text is Markdown, with the cursor at its end while `live`. A `dropped` message (the agent
 * refused the turn) is greyed, carries a crossed edge and says so in words; nothing is struck through.
 */
export function chatMessage({ message, level, expanded, class: className }: ChatMessageProps): VNode {
  const user = message.from === "user";
  const dropped = message.dropped === true;
  const parts = Array.isArray(message.parts)
    ? message.parts.filter((part): part is ChatPart => typeof part === "object" && part !== null)
    : [];
  const last = parts.length - 1;
  const live = message.live === true && !user;
  // the cursor rides at the end of the last text; a message that ends in something else gets it on a line of its own
  const liveText = live && parts[last]?.type === "text";
  return h(
    "div",
    {
      "data-role": user ? "user" : "agent",
      "data-dropped": dropped,
      class: cn(
        "relative min-w-0",
        user ? "rounded-sm border border-line bg-sunk px-3 py-2" : dropped && "pl-3",
        className,
      ),
    },
    dropped && droppedEdge(),
    user && h("div", { key: "label", "data-part": "label", class: "label text-ink-3" }, "You"),
    h(
      "div",
      {
        key: "body",
        "data-part": "body",
        class: cn("flex min-w-0 flex-col gap-2 text-sm leading-6", dropped ? "text-ink-3" : "text-ink"),
      },
      parts.map((part, i): VInput => {
        const key = `${i}:${part.type}`;
        if (part.type === "text" && !user)
          return keyed(
            markdown({
              text: words(part.text),
              level,
              live: liveText && i === last,
              class: dropped ? "text-ink-3" : undefined,
            }),
            key,
          );
        return keyed(chatPart({ part, id: message.id, expanded }), key);
      }),
      live && !liveText && h("div", { key: "cursor", class: "leading-5" }, cursor()),
    ),
    dropped &&
      h(
        "div",
        { key: "detail", "data-part": "detail", class: "label mt-1 text-ink-3" },
        "Not kept in the conversation",
      ),
  );
}

/* ── thought ── */

/** The body sits behind a hairline that drops from the chevron and lines up with the summary text. */
const THOUGHT =
  "[&>[data-part=body]]:ml-[5px] [&>[data-part=body]]:border-l [&>[data-part=body]]:border-line [&>[data-part=body]]:py-0 [&>[data-part=body]]:pl-3.5 [&>[data-part=body]]:mt-1";

export interface ChatThoughtProps {
  thought: ChatThought;
  /** Heading level a `#` heading in the thought gets. Default 3. */
  level?: number;
  class?: string;
}

/**
 * The agent's reasoning, closed until the reader opens it: "Thinking" with the cursor while it is `live`, "Thought"
 * once it has settled. The text is Markdown in the second ink behind a hairline. No texture: a finished thought is
 * not provisional.
 */
export function chatThought({ thought, level, class: className }: ChatThoughtProps): VNode {
  const live = thought.live === true;
  return disclosure(
    {
      summary: [
        h("span", { "data-part": "label", class: "label text-ink-3" }, live ? "Thinking" : "Thought"),
        live && cursor(),
        thought.dropped === true &&
          h("span", { key: "detail", "data-part": "detail", class: "label ml-2 text-ink-3" }, "Not kept"),
      ],
      class: cn(THOUGHT, className),
    },
    markdown({ text: words(thought.text), level, class: "text-ink-2" }),
  );
}
