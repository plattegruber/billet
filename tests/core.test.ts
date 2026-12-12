import { describe, expect, it, vi } from "vitest";
import { cn } from "../src/core/cn";
import { formatDuration, formatNumber, formatPercent } from "../src/core/format";
import { STATUSES, STATUS_META, TONE_TEXT, TONE_VAR } from "../src/core/status";
import { h, toHtml } from "../src/core/vnode";
import { clamp, niceMax, niceTicks } from "../src/core/charts/kit";
import { moveCard } from "../src/core/ui/board";
import { nextSort, sortRows, type TableRow } from "../src/core/ui/data-table";
import { createToaster } from "../src/core/ui/toast";

describe("vnode", () => {
  it("drops null, undefined and false; flattens children; stringifies numbers", () => {
    const node = h("p", { class: "a", title: undefined, hidden: false }, "x", null, false, [1, ["y"]]);
    expect(node.attrs).toEqual({ class: "a" });
    expect(node.children).toEqual(["x", "1", "y"]);
  });
  it("serialises to HTML and escapes text and attributes", () => {
    expect(toHtml(h("a", { href: 'x"y', disabled: true }, "1 < 2 & 3"))).toBe(
      '<a href="x&quot;y" disabled="">1 &lt; 2 &amp; 3</a>',
    );
  });
  it("writes style objects as kebab-case declarations", () => {
    expect(toHtml(h("i", { style: { "stroke-width": 2, "--k": "1" } }))).toContain('style="stroke-width:2;--k:1"');
  });
});

describe("status vocabulary", () => {
  it("has meta, a tone variable and a text class for every status", () => {
    for (const s of STATUSES) {
      const meta = STATUS_META[s];
      expect(meta.label).toBeTruthy();
      expect(TONE_VAR[meta.tone]).toMatch(/^var\(--color-/);
      expect(TONE_TEXT[meta.tone]).toMatch(/^text-/);
    }
  });
  it("only running work is active (motion means compute)", () => {
    expect(STATUSES.filter((s) => STATUS_META[s].active)).toEqual(["running"]);
  });
});

describe("format and helpers", () => {
  it("formats numbers, durations and ratios", () => {
    expect(formatNumber(1284)).toBe("1,284");
    expect(formatDuration(252)).toBe("4m 12s");
    expect(formatPercent(0.948, 1)).toBe("94.8%");
  });
  it("cn lets a later class win over an earlier one", () => {
    expect(cn("px-2 text-ink", false, "px-4")).toBe("text-ink px-4");
  });
  it("chart scales round up to a tidy maximum and include both ends", () => {
    expect(niceMax(17)).toBeGreaterThanOrEqual(17);
    const ticks = niceTicks(niceMax(17));
    expect(ticks[0]).toBe(0);
    expect(ticks[ticks.length - 1]).toBe(niceMax(17));
    expect(clamp(5, 0, 1)).toBe(1);
  });
});

describe("moveCard", () => {
  const cards = [
    { id: "a", title: "", column: "todo", status: "queued" as const },
    { id: "b", title: "", column: "todo", status: "queued" as const },
    { id: "c", title: "", column: "doing", status: "running" as const },
  ];
  const ids = (list: typeof cards, column: string) => list.filter((c) => c.column === column).map((c) => c.id);
  it("appends to another column", () => {
    const next = moveCard(cards, "a", "doing");
    expect(ids(next, "todo")).toEqual(["b"]);
    expect(ids(next, "doing")).toEqual(["c", "a"]);
  });
  it("inserts before a given card", () => {
    expect(ids(moveCard(cards, "b", "doing", "c"), "doing")).toEqual(["b", "c"]);
  });
  it("reorders inside a column", () => {
    expect(ids(moveCard(cards, "b", "todo", "a"), "todo")).toEqual(["b", "a"]);
  });
  it("does not mutate, and ignores unknown ids and self-drops", () => {
    const copy = structuredClone(cards);
    moveCard(cards, "a", "doing");
    expect(cards).toEqual(copy);
    expect(moveCard(cards, "zz", "doing")).toBe(cards);
    expect(moveCard(cards, "a", "todo", "a")).toBe(cards);
  });
});

describe("data table helpers", () => {
  const rows: TableRow[] = [
    { id: "1", cells: { name: "run 10", cost: { text: "1,200", sortValue: 1200 } } },
    { id: "2", cells: { name: "run 9", cost: { text: "900", sortValue: 900 } } },
    { id: "3", cells: { name: "run 100", cost: { text: "15", sortValue: 15 } } },
  ];
  it("sorts by sortValue when given, not by the formatted text", () => {
    expect(sortRows(rows, { column: "cost", direction: "asc" }).map((r) => r.id)).toEqual(["3", "2", "1"]);
  });
  it("sorts numbers inside text numerically", () => {
    expect(sortRows(rows, { column: "name", direction: "desc" }).map((r) => r.id)).toEqual(["3", "1", "2"]);
  });
  it("leaves the input alone and returns it untouched without a sort", () => {
    expect(sortRows(rows, undefined)).toBe(rows);
    sortRows(rows, { column: "cost", direction: "asc" });
    expect(rows[0].id).toBe("1");
  });
  it("nextSort starts ascending and flips on the same column", () => {
    expect(nextSort(undefined, "a")).toEqual({ column: "a", direction: "asc" });
    expect(nextSort({ column: "a", direction: "asc" }, "a").direction).toBe("desc");
    expect(nextSort({ column: "a", direction: "desc" }, "b")).toEqual({ column: "b", direction: "asc" });
  });
});

describe("createToaster", () => {
  it("pushes, notifies, caps the stack and dismisses", () => {
    const t = createToaster({ max: 2 });
    const seen = vi.fn();
    const off = t.subscribe(seen);
    const a = t.push({ title: "a", timeout: 0 });
    t.push({ title: "b", timeout: 0 });
    t.push({ title: "c", timeout: 0 });
    expect(t.get().map((x) => x.title)).toEqual(["b", "c"]);
    expect(seen).toHaveBeenCalledTimes(3);
    t.dismiss(a);
    off();
    t.push({ title: "d", timeout: 0 });
    expect(seen).toHaveBeenCalledTimes(4);
  });
  it("times out ordinary toasts but keeps failures", () => {
    vi.useFakeTimers();
    const t = createToaster();
    t.push({ title: "ok" });
    t.push({ title: "bad", status: "failed" });
    vi.advanceTimersByTime(6000);
    expect(t.get().map((x) => x.title)).toEqual(["bad"]);
    vi.useRealTimers();
  });
});
