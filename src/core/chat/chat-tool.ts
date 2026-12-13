/**
 * A tool call in the transcript: one row that says what the agent is doing and how it stands, which opens to the
 * evidence (what the tool returned, the change it wants to make, where, and with what input). Anything the agent asks
 * about the tool is drawn after the evidence and outside the part that opens, so a question can never be hidden.
 */
import { cn } from "../cn";
import { formatNumber } from "../format";
import { STATUS_META, TONE_TEXT, type Status } from "../status";
import { codeBlock } from "../ui/code-block";
import { diff, diffLines, diffStat, type DiffHunk } from "../ui/diff";
import { disclosure } from "../ui/disclosure";
import { icon, type IconName } from "../ui/icon";
import { markdown } from "../ui/markdown";
import { statusGlyph } from "../ui/status-lamp";
import { h, type VChild, type VInput, type VNode } from "../vnode";
import { CHAT_LIMITS, chatMore, chatPart, clampLines, droppedEdge, linesLabel } from "./chat-message";
import type { ChatItem, ChatTool, ChatToolDiff, ChatToolLocation } from "./chat-model";

/* ── tables ── */

/** The icon for each kind of tool an agent names. Kinds are open words: one that is not here gets no icon. */
export const TOOL_ICON: Readonly<Record<string, IconName>> = {
  read: "file",
  edit: "edit",
  delete: "minus",
  move: "folder",
  search: "search",
  execute: "terminal",
  think: "more",
  fetch: "external",
  switch_mode: "refresh",
};

/** The word beside a tool's title. Only what needs saying is shown; the rest is there for screen readers. */
const TOOL_WORD: Record<Status, { word: string; shown: boolean }> = {
  idle: { word: "Idle", shown: false },
  queued: { word: "Queued", shown: true },
  running: { word: "Running", shown: true },
  blocked: { word: "Needs you", shown: true },
  failed: { word: "Failed", shown: true },
  done: { word: "Done", shown: false },
};

/** Exceptions get a frame of their own: a failure its tone, a tool that waits on the reader the plate. */
const TOOL_FRAME: Partial<Record<Status, string>> = {
  failed: "border-fail",
  blocked: "border-ink shadow-plate",
};

/** The row is the summary of the disclosure; the evidence opens under a hairline. */
const TOOL_DETAIL =
  "[&>summary]:items-start [&>summary]:px-3 [&>summary]:py-2 [&>summary>svg]:mt-1 [&>[data-part=body]]:flex [&>[data-part=body]]:flex-col [&>[data-part=body]]:gap-3 [&>[data-part=body]]:border-t [&>[data-part=body]]:border-line [&>[data-part=body]]:p-3";
/** Inside another tool there is no frame: the row and its evidence stand directly in the parent's column. */
const TOOL_DETAIL_NESTED =
  "[&>summary]:items-start [&>summary>svg]:mt-1 [&>[data-part=body]]:flex [&>[data-part=body]]:flex-col [&>[data-part=body]]:gap-3 [&>[data-part=body]]:pt-1.5 [&>[data-part=body]]:pb-2 [[data-part=children]_[data-part=children]_[data-part=children]_&>[data-part=body]]:pl-0";
/**
 * What is nested stands behind a hairline, one step in. Three steps is as far as it goes: a chain of subagents any
 * deeper stays in that column, so the text keeps a width it can be read in on a narrow screen.
 */
const TOOL_CHILDREN =
  "ml-1.5 flex min-w-0 flex-col gap-3 border-l border-line pl-3 [[data-part=children]_[data-part=children]_[data-part=children]_&]:ml-0 [[data-part=children]_[data-part=children]_[data-part=children]_&]:border-l-0 [[data-part=children]_[data-part=children]_[data-part=children]_&]:pl-0";
/** The one moving mark of a running tool: the flowing link of `pipeline`, laid along the bottom edge. */
const TOOL_BELT =
  "absolute inset-x-0 bottom-0 h-0.5 animate-belt bg-[linear-gradient(90deg,var(--color-signal)_0_6px,transparent_6px_12px)] bg-size-[12px_2px]";
const STACK = "flex min-w-0 flex-col gap-2";

/* ── small tools ── */

const keyed = (node: VNode, key: string): VNode => ({ ...node, key });
const isStatus = (value: unknown): value is Status => typeof value === "string" && Object.hasOwn(STATUS_META, value);

/** Whether a raw value says anything: `{}` (what an agent sends before it knows the input), `[]` and `""` do not. */
function hasValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return false;
  if (typeof value !== "object") return true;
  return Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0;
}

const written = new WeakMap<object, string>();

/** A raw value as text: a string as it is, anything else as indented JSON. Never throws. */
function writeOut(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value !== "object" || value === null) return String(value);
  const known = written.get(value);
  if (known !== undefined) return known;
  let text: string;
  try {
    text = JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    // something that refers to itself, or holds a value JSON has no word for
    text = String(value);
  }
  written.set(value, text);
  return text;
}

/** "src/core/chat/chat-tool.ts" at line 42 → "src/core/chat/chat-tool.ts:42". */
function locationText({ path, line }: ChatToolLocation): string {
  const where = typeof path === "string" ? path : "";
  return typeof line === "number" && Number.isFinite(line) ? `${where}:${line}` : where;
}

const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** The end of a path is what tells files apart: beside a title only the last two segments are shown. */
function shortPath(path: string): string {
  const segments = path.split(/[\\/]/).filter(Boolean);
  return segments.length > 2 ? `…/${segments.slice(-2).join("/")}` : path;
}

/** An agent often sends output as one fenced block. Shown as written, the fence itself is noise. */
function unfence(text: string): string {
  const open = /^(`{3,}|~{3,})[^\n]*\n/.exec(text);
  if (!open) return text;
  const body = text.trimEnd();
  const close = body.lastIndexOf("\n");
  // the last line must be the same fence and nothing else, with something between the two
  if (close < open[0].length || body.slice(close + 1) !== open[1]) return text;
  return text.slice(open[0].length, close);
}

/* ── evidence ── */

const hunksOf = new WeakMap<ChatToolDiff, DiffHunk[]>();

/** The first `limit` rows of a diff. A hunk that is cut says so in its own range. */
function firstRows(hunks: DiffHunk[], limit: number): DiffHunk[] {
  const out: DiffHunk[] = [];
  let left = limit;
  for (const hunk of hunks) {
    if (left <= 0) break;
    if (hunk.lines.length <= left) {
      out.push(hunk);
      left -= hunk.lines.length;
      continue;
    }
    const lines = hunk.lines.slice(0, left);
    out.push({
      ...hunk,
      lines,
      oldLines: lines.filter((line) => line.kind !== "add").length,
      newLines: lines.filter((line) => line.kind !== "remove").length,
    });
    left = 0;
  }
  return out;
}

/** One change to a file: at most 400 rows, then a row that says how many more there are. */
function diffView(item: ChatToolDiff, key: string, id: string, expanded: boolean): VNode[] {
  let hunks = hunksOf.get(item);
  if (!hunks) {
    hunks = diffLines(
      typeof item.oldText === "string" ? item.oldText : null,
      typeof item.newText === "string" ? item.newText : "",
    );
    hunksOf.set(item, hunks);
  }
  let rows = 0;
  for (const hunk of hunks) rows += hunk.lines.length;
  const path = typeof item.path === "string" && item.path !== "" ? item.path : undefined;
  if (expanded || rows <= CHAT_LIMITS.diffRows) return [keyed(diff({ path, hunks }), key)];
  const { added, removed } = diffStat(hunks);
  return [
    // the count in the header would be of the rows shown: the row below gives the whole
    keyed(diff({ path, hunks: firstRows(hunks, CHAT_LIMITS.diffRows), class: "[&_[data-part=stat]]:hidden" }), key),
    keyed(
      chatMore({
        id,
        label: linesLabel(rows - CHAT_LIMITS.diffRows),
        detail: `+${formatNumber(added)} −${formatNumber(removed)} in all`,
      }),
      `${key}:more`,
    ),
  ];
}

interface WellOptions {
  key: string;
  /** The id of the tool: what "Show all" reports. */
  id: string;
  expanded: boolean;
  /** Shown in the header of the well. */
  title?: string;
  /** Accessible name when there is no title. */
  label: string;
  bytes: number;
  keep: "start" | "end";
}

/** Text as written in a sunk well, cut to its limit. What a tail left out is named above it, a head's below. */
function well(text: string, { key, id, expanded, title, label, bytes, keep }: WellOptions): VNode[] {
  const shown = expanded ? { text, hidden: 0 } : clampLines(text, { lines: CHAT_LIMITS.lines, bytes, keep });
  const more =
    shown.hidden > 0 &&
    keyed(chatMore({ id, label: linesLabel(shown.hidden, keep === "end" ? "earlier" : "more") }), `${key}:more`);
  // a copy button copies what is shown, so it waits until that is everything
  const code = keyed(codeBlock({ code: shown.text, title, label, copy: shown.hidden === 0 }), key);
  return [keep === "end" && more, code, keep === "start" && more].filter((node): node is VNode => !!node);
}

/** A raw value behind its own closed disclosure: there for whoever wants to check, out of the way otherwise. */
function raw(value: unknown, name: string, key: string, id: string, expanded: boolean): VNode {
  return keyed(
    disclosure(
      { summary: h("span", { class: "label text-ink-3" }, name) },
      h(
        "div",
        { class: STACK },
        well(writeOut(value), { key: "code", id, expanded, label: name, bytes: CHAT_LIMITS.rawBytes, keep: "start" }),
      ),
    ),
    key,
  );
}

/** Everything the tool block opens to, in reading order. Empty when the tool has nothing to show yet. */
function evidence(tool: ChatTool, level: number | undefined, expanded: boolean): VNode[] {
  const out: VNode[] = [];
  const { id } = tool;
  (Array.isArray(tool.content) ? tool.content : []).forEach((item, i) => {
    if (item?.type === "diff") return void out.push(...diffView(item, `content:${i}`, id, expanded));
    if (item?.type !== "parts" || !Array.isArray(item.parts)) return;
    item.parts.forEach((part, j) => {
      if (!part) return;
      const key = `content:${i}:${j}:${part.type}`;
      if (part.type !== "text") return void out.push(keyed(chatPart({ part, id, expanded }), key));
      if (typeof part.text !== "string" || part.text === "") return;
      // long output is not prose: reading megabytes as Markdown would stall the page for nothing
      if (part.text.length <= CHAT_LIMITS.markdownBytes) out.push(keyed(markdown({ text: part.text, level }), key));
      else
        out.push(
          ...well(unfence(part.text), { key, id, expanded, label: "Output", bytes: CHAT_LIMITS.bytes, keep: "end" }),
        );
    });
  });
  const said = out.length > 0;
  if (hasValue(tool.output)) {
    // with nothing else to read, text the tool returned is the evidence; beside content it is the raw copy
    if (typeof tool.output === "string" && !said)
      out.push(
        ...well(tool.output, {
          key: "output",
          id,
          expanded,
          title: "Output",
          label: "Output",
          bytes: CHAT_LIMITS.bytes,
          keep: "end",
        }),
      );
    else out.push(raw(tool.output, "Raw output", "output", id, expanded));
  }
  const locations = Array.isArray(tool.locations) ? tool.locations.filter(Boolean) : [];
  if (locations.length > 0) {
    const listed = expanded ? locations : locations.slice(0, CHAT_LIMITS.locations);
    out.push(
      h(
        "ul",
        { key: "locations", "data-part": "locations", class: "flex min-w-0 flex-col gap-0.5" },
        listed.map((location, i) =>
          h(
            "li",
            { key: i, class: "num flex min-w-0 items-start gap-2 text-xs leading-5 text-ink-2" },
            icon({ name: "file", class: "mt-1 text-ink-3" }),
            h("span", { class: "min-w-0 break-all" }, locationText(location)),
          ),
        ),
      ),
    );
    if (listed.length < locations.length)
      out.push(
        keyed(
          chatMore({ id, label: `${formatNumber(locations.length - listed.length)} more locations` }),
          "locations:more",
        ),
      );
  }
  if (hasValue(tool.input)) out.push(raw(tool.input, "Input", "input", id, expanded));
  return out;
}

/* ── which tools ask to be open ── */

const attention = new WeakMap<ChatItem[], Set<string>>();

/** The ids of every tool that needs the reader's eye, itself or through something inside it. One pass per list. */
function needsAttention(items: ChatItem[]): Set<string> {
  if (!Array.isArray(items)) return new Set();
  const known = attention.get(items);
  if (known) return known;
  const ids = new Set<string>();
  const parents = new Map<string, string | undefined>();
  for (const item of items) if (item?.kind === "tool") parents.set(item.id, item.parentId);
  // stops at a tool already marked: everything above it is marked too, and a chain that loops ends there
  const mark = (id: string | undefined) => {
    for (; id !== undefined && parents.has(id) && !ids.has(id); id = parents.get(id)) ids.add(id);
  };
  for (const item of items) {
    if (item?.kind === "tool" && (item.status === "blocked" || item.status === "failed")) mark(item.id);
    else if (item?.kind === "question" && item.toolId !== undefined) mark(item.toolId);
  }
  attention.set(items, ids);
  return ids;
}

/**
 * Whether a tool's detail should be asked open: it, or a tool inside it at any depth, is blocked or failed, or has a
 * question about it (open or answered). `chatThread` passes the answer as `slots.open`. The list is read once per
 * array object, so pass the model's `items` as they are (the model never changes an array in place).
 */
export function toolNeedsAttention(tool: ChatTool, items: ChatItem[]): boolean {
  return needsAttention(items).has(tool.id);
}

/* ── the block ── */

export interface ChatToolProps {
  tool: ChatTool;
  /** Drawn inside another tool's detail: no frame of its own. */
  nested?: boolean;
  /** Lift the size limits on diffs, output and raw data. */
  expanded?: boolean;
  /** Heading level a `#` heading in the tool's Markdown gets. Default 3. */
  level?: number;
  class?: string;
}

/** What the caller has already drawn for a tool. */
export interface ChatToolSlots {
  /** The items that belong inside this tool (a subagent's output), drawn: they go last in the detail, behind a hairline. */
  children?: VInput[];
  /** The question cards about this tool or one inside it, drawn: they go after the detail, never inside it. */
  questions?: VInput[];
  /** Something inside needs the reader (see `toolNeedsAttention`): ask the detail open. */
  open?: boolean;
}

/** What a caller handed over, as a plain list: nested lists opened up, nothing for what is not there. */
function flat(input: VInput, out: VChild[] = []): VChild[] {
  if (Array.isArray(input)) for (const child of input) flat(child, out);
  else if (input !== null && input !== undefined && input !== false)
    out.push(typeof input === "number" ? String(input) : input);
  return out;
}

/**
 * One tool call. The row reads: status glyph, kind icon, title, where, and a word for the status when it needs
 * saying (a `note` such as "Stopped" replaces it). The title shows three lines, and all of itself while the tool
 * waits on the reader; a command (`execute`) keeps its line breaks. A running tool has one moving mark, the belt
 * along its bottom edge; a `dropped` tool has none. With evidence to show, the row is the summary of a `<details>`;
 * that detail is asked open while the tool is blocked or failed, has a question, or `slots.open`, and is never
 * closed from here. Questions come after it.
 */
export function chatTool(
  { tool, nested = false, expanded = false, level, class: className }: ChatToolProps,
  slots: ChatToolSlots = {},
): VNode {
  const status: Status = isStatus(tool.status) ? tool.status : "idle";
  const meta = STATUS_META[status];
  const dropped = tool.dropped === true;
  const note = typeof tool.note === "string" && tool.note !== "" ? tool.note : dropped ? "Not kept" : undefined;
  const kind = typeof tool.toolKind === "string" ? tool.toolKind : "other";
  // a row always says something: the model's own word for a call that has no title
  const title = typeof tool.title === "string" && tool.title.trim() !== "" ? tool.title : "Tool call";
  const where = Array.isArray(tool.locations) ? tool.locations[0] : undefined;
  // a title that already names the file ("Read src/a.ts") needs no second copy of it beside it
  const place = where && typeof where.path === "string" && where.path !== "" && !title.includes(baseName(where.path));

  const row = h(
    "span",
    { class: "flex min-w-0 flex-1 items-start gap-2" },
    h(
      "svg",
      {
        viewBox: "0 0 12 12",
        "aria-hidden": "true",
        class: cn("mt-1 size-3 shrink-0", status === "idle" ? "text-ink-3" : TONE_TEXT[meta.tone]),
      },
      statusGlyph(status),
    ),
    Object.hasOwn(TOOL_ICON, kind)
      ? { ...icon({ name: TOOL_ICON[kind], class: "mt-1 text-ink-3" }), key: "icon" }
      : h("span", { key: "no-icon", "aria-hidden": "true", class: "size-3 shrink-0" }),
    h(
      "span",
      {
        "data-part": "title",
        class: cn(
          "min-w-0 flex-1 break-words",
          // three lines say what a tool is; while it waits on the reader, all of it is there to be read
          status !== "blocked" && "line-clamp-3",
          // a command keeps its line breaks: run together, the second line would read as words of the first
          kind === "execute" && "num whitespace-pre-wrap",
          dropped ? "text-ink-3" : status === "done" ? "text-ink-2" : "text-ink",
        ),
      },
      title,
    ),
    place &&
      h(
        "span",
        {
          key: "detail",
          "data-part": "detail",
          class: "num hidden max-w-[40%] shrink-0 truncate text-xs leading-5 text-ink-3 sm:block",
        },
        locationText({ ...where, path: shortPath(where.path) }),
      ),
    h(
      "span",
      {
        "data-part": "status",
        // one line, and never so wide that the title has nowhere to go
        class:
          note !== undefined || TOOL_WORD[status].shown
            ? "label max-w-[40%] shrink-0 truncate leading-5 text-ink-2"
            : "sr-only",
      },
      note ?? TOOL_WORD[status].word,
    ),
  );

  const children = flat(slots.children);
  const questions = flat(slots.questions);
  const body = evidence(tool, level, expanded);
  if (children.length > 0)
    body.push(h("div", { key: "children", "data-part": "children", class: TOOL_CHILDREN }, children));
  const open = status === "blocked" || status === "failed" || questions.length > 0 || slots.open === true;

  return h(
    "div",
    {
      "data-tool": tool.id,
      "data-status": status,
      class: cn(
        "relative min-w-0",
        !nested && "rounded-sm border bg-surface",
        !nested && (TOOL_FRAME[status] ?? "border-line"),
        // without a frame nothing keeps the row clear of the crossed edge
        nested && dropped && "pl-3",
        className,
      ),
    },
    dropped && droppedEdge(),
    body.length > 0
      ? keyed(
          disclosure({ summary: row, open: open || undefined, class: nested ? TOOL_DETAIL_NESTED : TOOL_DETAIL }, body),
          "detail",
        )
      : h(
          "div",
          { key: "row", class: cn("flex min-w-0 items-start gap-2 text-sm leading-5", nested ? "py-1" : "px-3 py-2") },
          // where the chevron of a tool with evidence stands, so the glyphs of a run of tools line up
          h("span", { "aria-hidden": "true", class: "size-3 shrink-0" }),
          row,
        ),
    questions.length > 0 && h("div", { key: "questions", "data-part": "questions", class: "min-w-0" }, questions),
    // nothing moves for work that was not kept: the turn it belonged to is over
    meta.active &&
      !dropped &&
      h("span", { key: "belt", "aria-hidden": "true", class: TOOL_BELT, style: { "--bl-belt-shift": "12px" } }),
  );
}
