// Segmented past its cells: which options are cells and which go under "More", and how an option reads there.
import { describe, expect, it } from "vitest";
import { SEGMENTED, segmentText, splitSegments, type SegmentedOption } from "../src/core/ui/segmented";

const VIEWS: SegmentedOption[] = ["a", "b", "c", "d", "e", "f"].map((value) => ({ value, label: value.toUpperCase() }));

describe("splitSegments", () => {
  it("makes every option a cell without a max, or with no more options than it", () => {
    expect(splitSegments(VIEWS)).toEqual({ shown: VIEWS, more: [] });
    expect(splitSegments(VIEWS, 6)).toEqual({ shown: VIEWS, more: [] });
    expect(splitSegments(VIEWS, Number.POSITIVE_INFINITY)).toEqual({ shown: VIEWS, more: [] });
  });

  it("puts the options past max under More, in order", () => {
    expect(splitSegments(VIEWS, 5)).toEqual({ shown: VIEWS.slice(0, 5), more: VIEWS.slice(5) });
    expect(splitSegments(VIEWS, 3.7)).toEqual({ shown: VIEWS.slice(0, 3), more: VIEWS.slice(3) });
  });

  it("keeps at least one cell, and survives what is not a list", () => {
    expect(splitSegments(VIEWS, 0)).toEqual({ shown: VIEWS.slice(0, 1), more: VIEWS.slice(1) });
    expect(splitSegments(VIEWS, -3)).toEqual({ shown: VIEWS.slice(0, 1), more: VIEWS.slice(1) });
    expect(splitSegments(undefined as unknown as SegmentedOption[], 2)).toEqual({ shown: [], more: [] });
  });
});

describe("segmentText", () => {
  it("is the label, with the count after a middle dot", () => {
    expect(segmentText({ value: "n", label: "Needs you", count: "25" })).toBe("Needs you · 25");
    expect(segmentText({ value: "d", label: "Done" })).toBe("Done");
    expect(segmentText({ value: "d", label: "Done", count: "" })).toBe("Done");
  });
});

describe("SEGMENTED.more", () => {
  // The select's first option, "More", is disabled, so `:has(:disabled)` is true of every More cell: asked that way,
  // the cell would always be drawn faded, and its words would fall under 4.5:1.
  it("fades only when the select is disabled, not because of its disabled placeholder option", () => {
    for (const checked of [false, true]) {
      const tokens = SEGMENTED.more("sm", checked).split(/\s+/);
      expect(tokens.filter((t) => t.startsWith("has-disabled:") || t.startsWith("has-enabled:"))).toEqual([]);
      expect(tokens).toContain("has-[select:disabled]:opacity-45");
    }
  });
});
