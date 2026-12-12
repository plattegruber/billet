import { describe, expect, it } from "vitest";
import { h, toHtml } from "../src/core/vnode";
import { factoryFloor } from "../src/core/iso/factory-floor";
import { isoBox } from "../src/core/iso/parts";
import { project } from "../src/core/iso/projection";
import { isoRover } from "../src/core/iso/rover";
import { drawOrder, isoScene, type IsoPart } from "../src/core/iso/scene";

const block = (
  key: string,
  at: [number, number, number],
  footprint: [number, number],
  extra: Partial<IsoPart> = {},
): IsoPart => ({ at, footprint, layer: 0, key, render: () => h("g"), ...extra });
const order = (parts: IsoPart[]) => drawOrder(parts).map((p) => p.key);
const before = (list: (string | undefined)[], a: string, b: string) => list.indexOf(a) < list.indexOf(b);

describe("projection", () => {
  it("+x runs down-right, +y down-left, +z up", () => {
    expect(project([1, 0, 0], 10)[0]).toBeGreaterThan(0);
    expect(project([1, 0, 0], 10)[1]).toBeGreaterThan(0);
    expect(project([0, 1, 0], 10)[0]).toBeLessThan(0);
    expect(project([0, 0, 1], 10)).toEqual([0, -10]);
  });
});

describe("draw order", () => {
  it("draws what is further back first, whatever the array order", () => {
    const far = block("far", [0, 0, 0], [1, 1]);
    const near = block("near", [2, 2, 0], [1, 1]);
    expect(order([near, far])).toEqual(["far", "near"]);
  });

  it("puts a long object behind a small one in front of its far end (centre points get this wrong)", () => {
    // A wall 10 long on x. A crate sits in front of the wall's far end: its centre is *further back* than the wall's.
    const wall = block("wall", [0, 0, 0], [10, 1]);
    const crate = block("crate", [0, 1.5, 0], [1, 1]);
    expect(before(order([crate, wall]), "wall", "crate")).toBe(true);
    expect(before(order([wall, crate]), "wall", "crate")).toBe(true);
  });

  it("orders a chain transitively", () => {
    const a = block("a", [0, 0, 0], [8, 1]);
    const b = block("b", [0, 1, 0], [1, 6]);
    const c = block("c", [1, 7, 0], [1, 1]);
    const out = order([c, b, a]);
    expect(before(out, "a", "b")).toBe(true);
    expect(before(out, "b", "c")).toBe(true);
  });

  it("keeps layers apart: floor, then objects, then labels", () => {
    const floor = block("floor", [0, 0, 0], [20, 20], { layer: -2 });
    const label = block("label", [0, 0, 0], [0, 0], { layer: 1 });
    const thing = block("thing", [5, 5, 0], [1, 1]);
    expect(order([label, thing, floor])).toEqual(["floor", "thing", "label"]);
  });

  it("honours an explicit depth, survives a cycle, skips falsy entries and flattens lists", () => {
    const back = block("back", [9, 9, 0], [1, 1], { depth: -100 });
    const front = block("front", [0, 0, 0], [1, 1]);
    expect(order([front, back])[0]).toBe("back");
    // three slabs each partly in front of the next
    const cyc = [block("p", [0, 0, 0], [3, 1]), block("q", [2, 0.5, 0], [1, 3]), block("r", [0.5, 2, 0], [3, 1])];
    expect(order(cyc).sort()).toEqual(["p", "q", "r"]);
    expect(drawOrder([null, false, [front, [back]], undefined]).length).toBe(2);
  });
});

describe("rover", () => {
  it("is drawn once per stretch of its route, behind what it passes behind", () => {
    const machine = isoBox({ at: [2, 0, 0], size: [1, 1, 1], key: "machine" });
    // drives along x in front of the machine, then loops behind it
    const rover = isoRover({
      route: [
        [0, 2, 0],
        [5, 2, 0],
        [5, -1, 0],
        [0, -1, 0],
      ],
      key: "rv",
    });
    const parts = drawOrder([machine, rover]);
    const keys = parts.map((p) => p.key ?? "");
    expect(keys.filter((k) => k.startsWith("rv")).length).toBeGreaterThanOrEqual(2);
    const m = keys.indexOf("machine");
    expect(keys.slice(0, m).some((k) => k.startsWith("rv"))).toBe(true);
    expect(keys.slice(m + 1).some((k) => k.startsWith("rv"))).toBe(true);
  });
  it("stays a single drawing when nothing is in its way", () => {
    expect(
      drawOrder([
        isoRover({
          route: [
            [0, 0, 0],
            [3, 0, 0],
          ],
          loop: "shuttle",
          key: "rv",
        }),
      ]).length,
    ).toBe(1);
  });
});

describe("factoryFloor", () => {
  const stations = ["Intake", "Plan", "Build", "Test", "Review", "Ship"].map((label, i) => ({
    id: label.toLowerCase(),
    label,
    status: i === 2 ? ("running" as const) : ("idle" as const),
  }));
  const html = (items: { id: string; at: string }[]) =>
    toHtml(isoScene(factoryFloor({ stations, items, title: "Line", rovers: 1 }), "t"));
  it("renders a labelled scene with every station name", () => {
    const out = html([]);
    expect(out).toContain('role="img"');
    for (const s of stations) expect(out).toContain(s.label);
  });
  it("draws an item where it is: adding one, or moving it, changes the drawing", () => {
    const none = html([]);
    const a = html([{ id: "WO-1", at: "plan" }]);
    const b = html([{ id: "WO-1", at: "build" }]);
    expect(a).not.toBe(none);
    expect(a).not.toBe(b);
  });
  it("is deterministic: same data, same markup", () => {
    expect(html([{ id: "WO-1", at: "plan" }])).toBe(html([{ id: "WO-1", at: "plan" }]));
  });
});
