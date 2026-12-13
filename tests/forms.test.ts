// @vitest-environment jsdom
// Form recipes and the field wiring. The recipes are class strings, so what is asserted is the hooks a consumer
// (and the shells) rely on: which state each part answers to, and that a consumer's class still wins.
import { afterEach, describe, expect, it } from "vitest";
import { CHOICE } from "../src/core/ui/choice";
import {
  CHECKBOX,
  FIELD,
  SELECT,
  fieldControl,
  fieldIds,
  fieldNoteId,
  inputClass,
  joinIds,
  requiredMark,
  textareaClass,
  wireField,
} from "../src/core/ui/field";
import { FIELDSET } from "../src/core/ui/fieldset";
import { INPUT_GROUP, inputGroupControlClass } from "../src/core/ui/input-group";
import { RADIO } from "../src/core/ui/radio";
import { SEGMENTED } from "../src/core/ui/segmented";
import { toHtml } from "../src/core/vnode";

const tokens = (cls: string) => cls.split(/\s+/);

describe("inputClass and textareaClass", () => {
  it("a readonly control sits in a well, keyed on the attribute so a select or a disabled input is not caught", () => {
    for (const cls of [inputClass(), textareaClass(), SELECT.select()]) {
      expect(tokens(cls)).toEqual(expect.arrayContaining(["[&[readonly]]:bg-sunk", "[&[readonly]]:hover:border-line"]));
      expect(cls).not.toContain("read-only:");
    }
  });
  it("invalid swaps the hairline for the fail tone", () => {
    expect(tokens(inputClass({ invalid: true }))).toContain("border-fail");
    expect(tokens(inputClass({ invalid: true }))).not.toContain("border-line");
    expect(tokens(inputClass())).toContain("border-line");
  });
  it("a textarea is a fixed box by default and sizes itself with autosize", () => {
    const fixed = tokens(textareaClass());
    expect(fixed).toContain("min-h-20");
    expect(fixed).not.toContain("field-sizing-content");
    const auto = tokens(textareaClass({ autosize: true }));
    expect(auto).toEqual(expect.arrayContaining(["field-sizing-content", "min-h-9", "max-h-48", "resize-none"]));
    expect(auto).not.toContain("min-h-20");
  });
  it("a consumer class wins over the recipe", () => {
    expect(tokens(textareaClass({ autosize: true, class: "max-h-96" }))).toContain("max-h-96");
    expect(tokens(textareaClass({ autosize: true, class: "max-h-96" }))).not.toContain("max-h-48");
    expect(tokens(inputClass({ class: "h-12" }))).not.toContain("h-9");
  });
});

describe("RADIO", () => {
  it("has the same parts as CHECKBOX: a hidden native input the frame answers to", () => {
    expect(RADIO.input).toBe(CHECKBOX.input);
    expect(tokens(RADIO.box)).toEqual(
      expect.arrayContaining(["size-4", "rounded-xs", "border-ink", "peer-focus-visible:focus-ring"]),
    );
    expect(tokens(RADIO.root())).toContain("has-disabled:opacity-45");
    expect(tokens(RADIO.root("gap-3"))).toContain("gap-3");
  });
  it("is told from a checkbox by its mark: a square that appears when chosen, in a frame that does not fill", () => {
    expect(tokens(RADIO.dot)).toEqual(expect.arrayContaining(["size-2", "bg-ink", "scale-0"]));
    expect(tokens(RADIO.box)).toContain("peer-checked:*:scale-100");
    expect(tokens(RADIO.box)).not.toContain("peer-checked:bg-ink");
    expect(tokens(CHECKBOX.box)).toContain("peer-checked:bg-ink");
  });
});

describe("FIELDSET", () => {
  it("borrows the label, hint and error looks of FIELD", () => {
    for (const t of tokens(FIELD.label)) expect(tokens(FIELDSET.legend)).toContain(t);
    for (const t of tokens(FIELD.hint)) expect(tokens(FIELDSET.hint)).toContain(t);
    for (const t of tokens(FIELD.error)) expect(tokens(FIELDSET.error)).toContain(t);
  });
  it("stacks its controls unless asked for a row", () => {
    expect(tokens(FIELDSET.body())).toContain("flex-col");
    expect(tokens(FIELDSET.body("vertical"))).toContain("flex-col");
    expect(tokens(FIELDSET.body("horizontal"))).toContain("flex-wrap");
    expect(tokens(FIELDSET.body("horizontal"))).not.toContain("flex-col");
  });
});

describe("CHOICE", () => {
  it("the card answers to the control inside it: chosen, focused, disabled", () => {
    expect(tokens(CHOICE.root())).toEqual(
      expect.arrayContaining([
        "border-line",
        "bg-surface",
        "has-checked:border-ink",
        "has-checked:bg-sunk",
        "has-focus-visible:focus-ring",
        "has-disabled:opacity-45",
      ]),
    );
    expect(tokens(CHOICE.root("w-full"))).toContain("w-full");
  });
  it("draws the radio's or the checkbox's own frame, and leaves the focus ring to the card", () => {
    expect(tokens(CHOICE.mark())).toContain("peer-checked:*:scale-100");
    expect(tokens(CHOICE.mark("radio"))).toContain("peer-checked:*:scale-100");
    expect(tokens(CHOICE.mark("checkbox"))).toContain("peer-checked:bg-ink");
    expect(tokens(CHOICE.mark("checkbox"))).not.toContain("peer-checked:*:scale-100");
    for (const type of ["radio", "checkbox"] as const)
      expect(tokens(CHOICE.mark(type))).toContain("peer-focus-visible:outline-none!");
  });
});

describe("INPUT_GROUP", () => {
  const ring = "has-[:is(input,textarea,select):focus-visible]:focus-ring";
  it("the frame takes the control's focus ring and disabled look, not a button's", () => {
    const root = tokens(INPUT_GROUP.root());
    expect(root).toEqual(
      expect.arrayContaining([
        "rounded-sm",
        "border",
        "bg-surface",
        ring,
        "has-[:is(input,textarea,select):focus-visible]:border-ink",
        "has-[:is(input,textarea,select):disabled]:opacity-45",
      ]),
    );
    expect(root).not.toContain("has-disabled:opacity-45");
  });
  it("invalid and size", () => {
    expect(tokens(INPUT_GROUP.root({ invalid: true }))).toContain("border-fail");
    expect(tokens(INPUT_GROUP.root({ invalid: true }))).not.toContain("border-line");
    expect(tokens(INPUT_GROUP.root())).toEqual(expect.arrayContaining(["border-line", "min-h-9", "text-sm"]));
    expect(tokens(INPUT_GROUP.root({ size: "sm" }))).toEqual(expect.arrayContaining(["min-h-7", "text-xs"]));
    expect(tokens(INPUT_GROUP.root({ class: "items-end" }))).toContain("items-end");
    expect(tokens(INPUT_GROUP.root({ class: "items-end" }))).not.toContain("items-center");
  });
  it("the control is bare: no frame or ring of its own, and it takes the room that is left", () => {
    const control = tokens(INPUT_GROUP.control);
    expect(INPUT_GROUP.control).toBe(inputGroupControlClass());
    expect(control).toEqual(expect.arrayContaining(["min-w-0", "flex-1", "bg-transparent", "outline-none"]));
    expect(control).not.toContain("border");
    expect(control.some((t) => t.includes("focus-ring"))).toBe(false);
  });
  it("a multiline control sizes itself like an autosize textarea", () => {
    expect(tokens(inputGroupControlClass({ multiline: true }))).toEqual(
      expect.arrayContaining(["field-sizing-content", "max-h-48", "resize-none"]),
    );
    expect(tokens(inputGroupControlClass())).not.toContain("field-sizing-content");
    expect(tokens(inputGroupControlClass({ class: "num" }))).toContain("num");
  });
  it("an addon does not shrink", () => {
    expect(tokens(INPUT_GROUP.addon)).toContain("shrink-0");
  });
});

describe("SEGMENTED", () => {
  it("cells are the two control heights and share a hairline", () => {
    expect(tokens(SEGMENTED.item())).toEqual(expect.arrayContaining(["h-9", "border-line", "-ml-px"]));
    expect(tokens(SEGMENTED.item("md"))).toContain("h-9");
    expect(tokens(SEGMENTED.item("sm"))).toContain("h-7");
    expect(tokens(SEGMENTED.item("sm"))).not.toContain("h-9");
  });
  it("the chosen cell is inverted, and a cell shows focus and disabled for the radio inside it", () => {
    expect(tokens(SEGMENTED.item())).toEqual(
      expect.arrayContaining([
        "has-checked:bg-ink",
        "has-checked:text-surface",
        "has-focus-visible:focus-ring",
        "has-disabled:opacity-45",
      ]),
    );
    expect(SEGMENTED.input).toBe("sr-only");
    expect(SEGMENTED.legend).toBe("sr-only");
  });
});

describe("no recipe is round", () => {
  it("rule 7", () => {
    const all = [
      RADIO.root(),
      RADIO.box,
      RADIO.dot,
      CHOICE.root(),
      CHOICE.mark("radio"),
      CHOICE.mark("checkbox"),
      SEGMENTED.root(),
      SEGMENTED.item(),
      INPUT_GROUP.root(),
      INPUT_GROUP.addon,
    ].join(" ");
    expect(all).not.toContain("rounded-full");
  });
});

describe("field ids", () => {
  const ids = fieldIds("f1");
  it("fieldIds derives three distinct ids from one base", () => {
    expect(ids).toEqual({ control: "f1-control", hint: "f1-hint", error: "f1-error" });
    expect(fieldIds("x").control).toBe("x-control");
  });
  it("fieldNoteId: the error replaces the hint", () => {
    expect(fieldNoteId(ids, {})).toBeUndefined();
    expect(fieldNoteId(ids, { hasHint: true })).toBe("f1-hint");
    expect(fieldNoteId(ids, { hasError: true })).toBe("f1-error");
    expect(fieldNoteId(ids, { hasHint: true, hasError: true })).toBe("f1-error");
  });
  it("joinIds skips what is missing and gives undefined, not an empty attribute", () => {
    expect(joinIds("a", undefined, "b", false, null, "")).toBe("a b");
    expect(joinIds(undefined, false)).toBeUndefined();
    expect(joinIds()).toBeUndefined();
  });
  it("requiredMark shows an asterisk and says the word", () => {
    const host = document.createElement("div");
    host.innerHTML = toHtml(requiredMark());
    const mark = host.firstElementChild!;
    expect(mark.getAttribute("data-part")).toBe("required");
    expect(mark.querySelector('[aria-hidden="true"]')?.textContent).toBe("*");
    expect(mark.querySelector(".sr-only")?.textContent).toBe(" required");
  });
});

describe("wireField", () => {
  const ids = fieldIds("f");
  const disposers: (() => void)[] = [];
  afterEach(() => {
    disposers.splice(0).forEach((off) => off());
    document.body.innerHTML = "";
  });
  /** A field as the shells render it: its own label first, then whatever control the consumer put in. */
  const field = (inner: string) => {
    const root = document.createElement("div");
    root.innerHTML = `<label for="${ids.control}">Name</label>${inner}<p id="${ids.hint}">Hint</p>`;
    document.body.append(root);
    return { root, label: root.querySelector("label")! };
  };
  const wire = (root: HTMLElement, notes: Parameters<typeof wireField>[2] = { hasHint: true }) => {
    const off = wireField(root, ids, notes);
    disposers.push(off);
    return off;
  };
  // MutationObserver callbacks are delivered after the current task
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("gives a bare control an id, points the label at it and describes it with the hint", () => {
    const { root, label } = field("<input>");
    const input = root.querySelector("input")!;
    wire(root);
    expect(input.id).toBe("f-control");
    expect(label.htmlFor).toBe("f-control");
    expect([...input.labels!]).toEqual([label]);
    expect(input.getAttribute("aria-describedby")).toBe("f-hint");
  });
  it("keeps the control's own id and its own descriptions", () => {
    const { root, label } = field('<input id="email" aria-describedby="why">');
    const input = root.querySelector("input")!;
    wire(root);
    expect(input.id).toBe("email");
    expect(label.htmlFor).toBe("email");
    expect(input.getAttribute("aria-describedby")).toBe("why f-hint");
  });
  it("describes with the error when there is one, and with nothing when there is neither", () => {
    const a = field("<input>");
    wire(a.root, { hasHint: true, hasError: true });
    expect(a.root.querySelector("input")!.getAttribute("aria-describedby")).toBe("f-error");
    const b = field("<textarea></textarea>");
    wire(b.root, {});
    expect(b.root.querySelector("textarea")!.hasAttribute("aria-describedby")).toBe(false);
    expect(b.root.querySelector("textarea")!.id).toBe("f-control");
  });
  it("cleanup takes out only what it added", () => {
    const own = field('<input id="email" aria-describedby="why">');
    const off = wire(own.root);
    off();
    const kept = own.root.querySelector("input")!;
    expect(kept.id).toBe("email");
    expect(kept.getAttribute("aria-describedby")).toBe("why");
    expect(own.label.getAttribute("for")).toBe("f-control");

    const bare = field("<input>");
    const offBare = wire(bare.root);
    offBare();
    const input = bare.root.querySelector("input")!;
    expect(input.hasAttribute("id")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });
  it("leaves alone a description the consumer had already written with the same id", () => {
    const { root } = field('<input aria-describedby="f-hint">');
    const off = wire(root);
    off();
    expect(root.querySelector("input")!.getAttribute("aria-describedby")).toBe("f-hint");
  });
  it("picks the first real control: a leading button and a hidden input are passed over", () => {
    const { root, label } = field('<input type="hidden" name="token"><button>Paste</button><select></select>');
    expect(fieldControl(root)).toBe(root.querySelector("select"));
    wire(root);
    expect(root.querySelector("select")!.id).toBe("f-control");
    expect(root.querySelector("button")!.hasAttribute("id")).toBe(false);
    expect(label.htmlFor).toBe("f-control");
  });
  it("falls back to a button: a picker's trigger", () => {
    const { root, label } = field("<button>main</button>");
    wire(root);
    expect(root.querySelector("button")!.getAttribute("aria-describedby")).toBe("f-hint");
    expect([...root.querySelector("button")!.labels]).toEqual([label]);
  });
  it("wires a switch that sits in its own label: two labels side by side, none nested", () => {
    const { root, label } = field('<label><input type="checkbox" role="switch">Live</label>');
    wire(root);
    const input = root.querySelector("input")!;
    // the field's own label is the one pointed at the control; the control's label is left as it was
    expect(label.htmlFor).toBe("f-control");
    expect(input.closest("label")!.hasAttribute("for")).toBe(false);
    expect([...input.labels!]).toEqual([label, input.closest("label")]);
  });
  it("re-wires when the control is replaced", async () => {
    const { root, label } = field('<input id="first">');
    wire(root);
    expect(label.htmlFor).toBe("first");
    const next = document.createElement("select");
    root.querySelector("input")!.replaceWith(next);
    await settle();
    expect(next.id).toBe("f-control");
    expect(next.getAttribute("aria-describedby")).toBe("f-hint");
    expect(label.htmlFor).toBe("f-control");
  });
  it("wires a control that arrives later", async () => {
    const { root, label } = field("");
    wire(root);
    const late = document.createElement("input");
    label.after(late);
    await settle();
    expect(late.id).toBe("f-control");
    expect(late.getAttribute("aria-describedby")).toBe("f-hint");
  });
  it("puts its description back when something overwrites the attribute", async () => {
    const { root } = field("<input>");
    const input = root.querySelector("input")!;
    wire(root);
    input.setAttribute("aria-describedby", "tip");
    await settle();
    expect(input.getAttribute("aria-describedby")).toBe("tip f-hint");
  });
  it("stops following after cleanup", async () => {
    const { root } = field("<input>");
    const off = wire(root);
    off();
    const next = document.createElement("input");
    root.querySelector("input")!.replaceWith(next);
    await settle();
    expect(next.hasAttribute("id")).toBe(false);
    expect(next.hasAttribute("aria-describedby")).toBe(false);
  });
});
