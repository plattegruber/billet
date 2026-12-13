// @vitest-environment jsdom
// TEMPORARY reviewer probe for C2. Delete before finishing.
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { schemaFields, type SchemaField } from "../src/core/ui/schema-fields";
import { firstInvalid, readSchemaForm, schemaFieldAt, schemaForm } from "../src/core/ui/schema-form";
import { toHtml } from "../src/core/vnode";
import { SchemaForm, type SchemaFormProps } from "../src/react/schema-form";
import SchemaFormHost from "./fixtures/SchemaFormHost.svelte";
import { reactive } from "./fixtures/props.svelte";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
process.env.TZ = "America/New_York";

const SHELLS = ["react", "react-strict", "svelte"] as const;
type Shell = (typeof SHELLS)[number];
type Props = Omit<SchemaFormProps, "className"> & { class?: string };

const cleanups: (() => void)[] = [];
let errors: MockInstance<typeof console.error>;
let warnings: MockInstance<typeof console.warn>;
beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  warnings = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = "";
  const said = [...errors.mock.calls, ...warnings.mock.calls].map((call) => String(call[0]).slice(0, 300));
  errors.mockRestore();
  warnings.mockRestore();
  expect(said).toEqual([]);
});

function show(shell: Shell, initial: Props) {
  const el = document.body.appendChild(document.createElement("div"));
  let set: (next: Partial<Props>) => void;
  if (shell !== "svelte") {
    let props = initial;
    let root!: Root;
    const view = ({ class: className, ...p }: Props): ReactNode => {
      const form = (
        <form noValidate>
          <SchemaForm className={className} {...p} />
          <button type="submit">Send answer</button>
        </form>
      );
      return shell === "react-strict" ? <StrictMode>{form}</StrictMode> : form;
    };
    act(() => {
      root = createRoot(el);
      root.render(view(props));
    });
    cleanups.push(() => act(() => root.unmount()));
    set = (next) => {
      props = { ...props, ...next };
      act(() => root.render(view(props)));
    };
  } else {
    const props = reactive(initial);
    const instance = mount(SchemaFormHost, { target: el, props });
    flushSync();
    cleanups.push(() => unmount(instance));
    set = (next) => {
      Object.assign(props, next);
      flushSync();
    };
  }
  const form = el.querySelector("form")!;
  const all = <T extends HTMLElement = HTMLInputElement>(selector: string) => [...form.querySelectorAll<T>(selector)];
  return {
    el,
    set,
    form,
    all,
    field: <T extends HTMLElement = HTMLInputElement>(n: number) => all<T>(`[data-field="${n}"]`),
    other: (n: number) => form.querySelector<HTMLInputElement>(`[data-field-other="${n}"]`)!,
  };
}
function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function pick(el: HTMLSelectElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
}
const click = (el: HTMLElement) => {
  act(() => el.click());
  flushSync();
};

describe.each(SHELLS)("%s probe", (shell) => {
  it("radio groups with odd keys stay exclusive and read the pick", () => {
    const keys = ["", " ", "__proto__", "constructor", "length", "0", `a b"'<>&`, "Name", "name"];
    const schema = {
      type: "object",
      properties: Object.fromEntries(keys.map((k) => [k, { type: "string", enum: ["a", "b", "c"] }])),
    };
    // Object.fromEntries with __proto__ makes an own property
    const fields = schemaFields(schema);
    expect(fields.map((f) => f.key)).toEqual(["0", "", " ", "__proto__", "constructor", "length", `a b"'<>&`, "Name", "name"]);
    const view = show(shell, { fields, idPrefix: "q" });
    const report: Record<string, unknown> = {};
    fields.forEach((f, n) => {
      const radios = view.field(n);
      expect(radios).toHaveLength(4);
      click(radios[1]);
      click(radios[3]);
      report[JSON.stringify(f.key)] = radios.map((r) => r.checked);
    });
    const result = readSchemaForm(view.form, fields);
    console.log(shell, JSON.stringify(report), JSON.stringify(result));
    for (const f of fields) expect([f.key, result.values[f.key]]).toEqual([f.key, "c"]);
  });

  it("name and value attributes for the empty key and empty values are really in the DOM", () => {
    const fields: SchemaField[] = [
      { type: "select", key: "", label: "x", required: false, options: [{ value: "a", label: "A" }] },
      { type: "text", key: "", label: "y", required: false },
    ];
    const view = show(shell, { fields, idPrefix: "q" });
    const facts = view.all("[data-field]").map((el) => [el.getAttribute("name"), el.getAttribute("value")]);
    console.log(shell, JSON.stringify(facts));
    expect(view.field(0)[0].getAttribute("value")).toBe("");
    expect(view.field(0)[0].value).toBe("");
  });

  it("every type and constraint, filled like a person", () => {
    const schema = {
      type: "object",
      properties: {
        plain: { type: "string" },
        req: { type: "string" },
        min: { type: "string", minLength: 3 },
        max: { type: "string", maxLength: 5 },
        long: { type: "string", maxLength: 1000 },
        pat: { type: "string", pattern: "^[a-z]+$" },
        email: { type: "string", format: "email" },
        uri: { type: "string", format: "uri" },
        date: { type: "string", format: "date" },
        dt: { type: "string", format: "date-time" },
        num: { type: "number", minimum: -1.5, maximum: 2.5 },
        int: { type: "integer", minimum: 0, maximum: 10 },
        bool: { type: "boolean" },
        boolReq: { type: "boolean" },
        sel: { type: "string", enum: ["a", "b"] },
        selReq: { type: "string", oneOf: [{ const: "x", title: "X", description: "d" }, { const: "y", title: "Y" }] },
        big: { type: "string", enum: ["1", "2", "3", "4", "5", "6", "7"] },
        bigReq: { type: "string", enum: ["1", "2", "3", "4", "5", "6", "7"] },
        multi: { type: "array", items: { type: "string", enum: ["p", "q", "r"] }, minItems: 2, maxItems: 2 },
        multiReq: { type: "array", items: { anyOf: [{ const: "p", title: "P" }, { const: "q", title: "Q" }] } },
        odd: { type: "object" },
      },
      required: ["req", "boolReq", "selReq", "bigReq", "multiReq"],
    };
    const fields = schemaFields(schema);
    const view = show(shell, { fields, idPrefix: "q" });
    const idx = (key: string) => fields.findIndex((f) => f.key === key);
    const f = <T extends HTMLElement = HTMLInputElement>(key: string) => view.field<T>(idx(key));
    // nothing filled
    const empty = readSchemaForm(view.form, fields);
    expect(empty).toEqual({
      values: { bool: false, boolReq: false, multiReq: [] },
      valid: false,
      errors: { req: "Enter an answer", selReq: "Choose one", bigReq: "Choose one", multiReq: "Choose at least one" },
    });
    // wrong things
    type(f("req")[0], "  ");
    type(f("min")[0], "ab");
    type(f("max")[0], "abcdef");
    type(f("pat")[0], "ABC");
    type(f("email")[0], "nope");
    type(f("uri")[0], "nope");
    type(f("num")[0], "3");
    type(f("int")[0], "1.5");
    click(f("multi")[0]);
    const wrong = readSchemaForm(view.form, fields);
    expect(wrong.errors).toEqual({
      req: "Enter an answer",
      min: "At least 3 characters",
      max: "At most 5 characters",
      pat: "This does not match the expected format",
      email: "Enter an email address",
      uri: "Enter a full address, such as https://example.com",
      num: "Enter 2.5 or less",
      int: "Enter a whole number",
      selReq: "Choose one",
      bigReq: "Choose one",
      multi: "Choose at least 2",
      multiReq: "Choose at least one",
    });
    // render the errors, then fix while errors are on the page
    view.set({ errors: wrong.errors });
    expect(firstInvalid(view.form, wrong.errors)).toBe(f("req")[0]);
    type(f("plain")[0], " spaced ");
    type(f("req")[0], "r");
    type(f("min")[0], "abc");
    type(f("max")[0], "abcde");
    type(f<HTMLTextAreaElement>("long")[0], "a\nb");
    type(f("pat")[0], "abc");
    type(f("email")[0], " a@b.co ");
    type(f("uri")[0], "https://example.com/x?y=1");
    type(f("date")[0], "2026-12-13");
    type(f("dt")[0], "2026-12-13T10:30");
    type(f("num")[0], "-1.5");
    type(f("int")[0], "10");
    click(f("bool")[0]);
    click(f("sel")[2]);
    click(f("selReq")[0]);
    pick(f<HTMLSelectElement>("big")[0], "7");
    pick(f<HTMLSelectElement>("bigReq")[0], "1");
    click(f("multi")[2]);
    click(f("multiReq")[1]);
    const good = readSchemaForm(view.form, fields);
    expect(good).toEqual({
      values: {
        plain: " spaced ",
        req: "r",
        min: "abc",
        max: "abcde",
        long: "a\nb",
        pat: "abc",
        email: "a@b.co",
        uri: "https://example.com/x?y=1",
        date: "2026-12-13",
        dt: "2026-12-13T15:30:00.000Z",
        num: -1.5,
        int: 10,
        bool: true,
        boolReq: false,
        sel: "b",
        selReq: "x",
        big: "7",
        bigReq: "1",
        multi: ["p", "r"],
        multiReq: ["q"],
      },
      valid: true,
      errors: {},
    });
    // third of multi → too many
    click(f("multi")[1]);
    expect(readSchemaForm(view.form, fields).errors).toEqual({ multi: "Choose at most 2" });
    // back to "No answer" on optional radio
    click(f("sel")[0]);
    pick(f<HTMLSelectElement>("big")[0], "");
    click(f("multi")[1]);
    const back = readSchemaForm(view.form, fields);
    expect(back.valid).toBe(true);
    expect("sel" in back.values).toBe(false);
    expect("big" in back.values).toBe(false);
  });

  it("sixty fields and a 200-option select, option labels with markup", () => {
    const props: Record<string, unknown> = {};
    for (let i = 0; i < 60; i++)
      props[`k${i}`] =
        i % 3 === 0
          ? { type: "string", default: `d${i}` }
          : i % 3 === 1
            ? { type: "string", enum: ["<b>x</b>", "&amp;", `"q"`], enumNames: ["<img src=x onerror=alert(1)>", "&lt;", "</label>"] }
            : { type: "string", enum: Array.from({ length: 200 }, (_, j) => `o${j}`), default: "o199" };
    const fields = schemaFields({ type: "object", properties: props });
    const view = show(shell, { fields, idPrefix: "q" });
    expect(view.form.querySelector("img, b")).toBeNull();
    const ids = view.all("[id]").map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    click(view.field(1)[1]);
    click(view.field(4)[3]);
    const r = readSchemaForm(view.form, fields);
    expect(r.valid).toBe(true);
    expect(r.values.k1).toBe("<b>x</b>");
    expect(r.values.k4).toBe(`"q"`);
    expect(r.values.k2).toBe("o199");
    expect(r.values.k0).toBe("d0");
    expect(Object.keys(r.values)).toHaveLength(42);
    expect(view.field(1)[1].closest("label")!.textContent).toBe("<img src=x onerror=alert(1)>");
    expect(view.field<HTMLSelectElement>(2)[0].options).toHaveLength(201);
  });

  it("Other paths: text then another option; chosen and blank; chosen with text", () => {
    const fields: SchemaField[] = [
      {
        type: "select",
        key: "s",
        label: "S",
        required: false,
        options: [{ value: "a", label: "A" }],
        other: { key: "s_custom", label: "Other" },
      },
      {
        type: "multiselect",
        key: "m",
        label: "M",
        required: false,
        options: [{ value: "a", label: "A" }],
        other: { key: "m_custom", label: "Other" },
      },
    ];
    const view = show(shell, { fields, idPrefix: "q" });
    const read = () => readSchemaForm(view.form, fields);
    click(view.field(0).at(-1)!);
    expect(read().errors).toEqual({ s: "Type your own answer, or choose something else" });
    view.set({ errors: read().errors });
    expect(firstInvalid(view.form, read().errors)).toBe(view.other(0));
    type(view.other(0), "mine");
    expect(read().values).toEqual({ s_custom: "mine" });
    click(view.field(0)[1]);
    expect(read().values).toEqual({ s: "a" });
    click(view.field(0)[0]);
    expect(read().values).toEqual({});
    click(view.field(1).at(-1)!);
    expect(read().errors).toEqual({ m: "Type your own answer, or choose something else" });
    type(view.other(1), " x ");
    expect(read().values).toEqual({ m: [], m_custom: " x " });
    click(view.field(1)[0]);
    expect(read().values).toEqual({ m: ["a"], m_custom: " x " });
    click(view.field(1).at(-1)!);
    expect(read().values).toEqual({ m: ["a"] });
    expect(schemaFieldAt(view.other(1), fields)).toBe(fields[1]);
  });

  it("an error appears and disappears while typing in another field", () => {
    const fields = (): SchemaField[] => [
      { type: "text", key: "a", label: "A", required: true },
      { type: "text", key: "b", label: "B", required: false, maxLength: 500 },
      { type: "number", key: "c", label: "C", required: false, integer: true },
    ];
    const view = show(shell, { fields: fields(), idPrefix: "q" });
    const b = view.field<HTMLTextAreaElement>(1)[0];
    b.focus();
    type(b, "hello world");
    b.setSelectionRange(3, 7);
    for (let i = 0; i < 6; i++) {
      view.set({ fields: fields(), errors: i % 2 ? undefined : { a: "Enter an answer", c: "Enter a whole number" } });
      expect(view.field(1)[0]).toBe(b);
      expect(document.activeElement).toBe(b);
      expect([b.value, b.selectionStart, b.selectionEnd]).toEqual(["hello world", 3, 7]);
      expect(view.all('[data-part="error"]')).toHaveLength(i % 2 ? 0 : 2);
    }
  });

  it("defaults of every type, incl. ones that do not fit", () => {
    const fields = schemaFields({
      type: "object",
      properties: {
        t: { type: "string", default: "<x> & \"y\"" },
        ta: { type: "string", maxLength: 999, default: "\nleading newline\n" },
        n: { type: "number", default: 1e21 },
        n2: { type: "number", default: 1e-7 },
        i: { type: "integer", default: -0 },
        b: { type: "boolean", default: true },
        s: { type: "string", enum: ["a", "b"], default: "b" },
        sBad: { type: "string", enum: ["a", "b"], default: "zzz" },
        big: { type: "string", enum: ["1", "2", "3", "4", "5", "6", "7"], default: "7" },
        m: { type: "array", items: { enum: ["a", "b", "c"] }, default: ["c", "a", "zzz"] },
        d: { type: "string", format: "date", default: "2026-02-28" },
        dt: { type: "string", format: "date-time", default: "2026-07-04T12:00:00+02:00" },
        e: { type: "string", format: "email", default: "a@b.co" },
        u: { type: "string", format: "uri", default: "https://example.com" },
      },
    });
    const view = show(shell, { fields, idPrefix: "q" });
    const r = readSchemaForm(view.form, fields);
    console.log(shell, JSON.stringify(r));
    expect(r.valid).toBe(true);
    expect(r.values).toEqual({
      t: "<x> & \"y\"",
      ta: "\nleading newline\n",
      n: 1e21,
      n2: 1e-7,
      i: 0,
      b: true,
      s: "b",
      big: "7",
      m: ["a", "c"],
      d: "2026-02-28",
      dt: "2026-07-04T10:00:00.000Z",
      e: "a@b.co",
      u: "https://example.com",
    });
    act(() => view.form.reset());
    flushSync();
    expect(readSchemaForm(view.form, fields).values).toEqual(r.values);
  });

  it("fields that change shape under the reader do not throw or warn", () => {
    const a: SchemaField[] = [
      { type: "text", key: "k", label: "K", required: false },
      { type: "select", key: "s", label: "S", required: false, options: [{ value: "a", label: "A" }] },
    ];
    const b: SchemaField[] = [
      { type: "select", key: "k", label: "K", required: true, options: Array.from({ length: 9 }, (_, i) => ({ value: `${i}`, label: `${i}` })) },
      { type: "multiselect", key: "s", label: "S", required: false, options: [{ value: "a", label: "A" }], other: { key: "o", label: "Other" } },
      { type: "boolean", key: "n", label: "N", required: false },
    ];
    const view = show(shell, { fields: a, idPrefix: "q" });
    view.set({ fields: b });
    view.set({ fields: [] });
    view.set({ fields: a, disabled: true });
    view.set({ fields: b, disabled: false, errors: { k: "x", s: "y", n: "z" } });
    expect(view.all('[data-part="error"]')).toHaveLength(3);
    // duplicate keys in a hand-built array
    view.set({ fields: [a[0], a[0], a[1], a[1]], errors: undefined });
    expect(view.all("[data-field]").length).toBe(6);
    click(view.field(2)[1]);
    console.log(shell, "dup radios", view.field(2).map((r) => r.checked), view.field(3).map((r) => r.checked));
  });

  it("very long strings and empty everything", () => {
    const long = "x".repeat(100_000);
    const fields: SchemaField[] = [
      { type: "text", key: long, label: long, detail: long, required: true, default: long },
      { type: "select", key: "s", label: "", required: false, options: [] },
      { type: "multiselect", key: "m", label: "", required: true, options: [] },
      { type: "select", key: "e", label: "", required: true, options: [], other: { key: "", label: "" } },
      { type: "unsupported", key: "", label: "", required: false, reason: "" },
    ];
    const view = show(shell, { fields, idPrefix: "", label: "", errors: { [long]: long } });
    const r = readSchemaForm(view.form, fields);
    expect(r.values[long]).toBe(long);
    expect(toHtml(schemaForm({ fields, idPrefix: "" })).length).toBeGreaterThan(300_000);
  });
});
