// @vitest-environment jsdom
// Form shells, mounted in both frameworks: the same props must give the same DOM facts, the same form data and the
// same callbacks. What a browser does by itself (arrow keys in a radio group) is not re-tested; what makes it work
// (one `name`, real `checked` state) is.
import { act, createRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { inputGroupControlClass } from "../src/core/ui/input-group";
import type { RadioOption } from "../src/core/ui/radio";
import { Checkbox } from "../src/react/checkbox";
import { Choice } from "../src/react/choice";
import { Field, type FieldProps } from "../src/react/field";
import { Fieldset, type FieldsetProps } from "../src/react/fieldset";
import { Input, Textarea as TextareaFromInput } from "../src/react/input";
import { InputGroup } from "../src/react/input-group";
import { Radio, RadioGroup, type RadioGroupProps } from "../src/react/radio";
import { Segmented, type SegmentedProps } from "../src/react/segmented";
import { Select } from "../src/react/select";
import { Switch } from "../src/react/switch";
import { Textarea } from "../src/react/textarea";
import FormsBound from "./fixtures/FormsBound.svelte";
import FormsChoice from "./fixtures/FormsChoice.svelte";
import FormsControls from "./fixtures/FormsControls.svelte";
import FormsField from "./fixtures/FormsField.svelte";
import FormsFieldset from "./fixtures/FormsFieldset.svelte";
import FormsInputGroup from "./fixtures/FormsInputGroup.svelte";
import FormsRadioGroup from "./fixtures/FormsRadioGroup.svelte";
import FormsSegmented from "./fixtures/FormsSegmented.svelte";
import { reactive } from "./fixtures/props.svelte";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = "";
});
const host = () => document.body.appendChild(document.createElement("div"));

/** Mount a React view of `props`; `set` re-renders it with some of them changed, as a parent would. */
function react<P extends object>(view: (props: P) => ReactNode, initial: P = {} as P) {
  const el = host();
  let props = initial;
  let root!: Root;
  act(() => {
    root = createRoot(el);
    root.render(view(props));
  });
  cleanups.push(() => act(() => root.unmount()));
  const set = (next: Partial<P>) => {
    props = { ...props, ...next };
    act(() => root.render(view(props)));
  };
  return { el, set };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function svelte<P extends object>(component: any, initial: P = {} as P) {
  const el = host();
  const props = reactive(initial);
  const instance = mount(component, { target: el, props });
  flushSync();
  cleanups.push(() => unmount(instance));
  const set = (next: Partial<P>) => {
    Object.assign(props, next);
    flushSync();
  };
  return { el, set };
}

const click = (el: Element | null | undefined) => {
  act(() => (el as HTMLElement).click());
  flushSync();
};
// MutationObserver callbacks (the field re-wiring) are delivered after the current task
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
const tokens = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/);
const radios = (el: Element) => [...el.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
const chosen = (el: Element) => radios(el).find((r) => r.checked)?.value;
/** The text of the elements an `aria-describedby` points at, in order. */
const described = (el: Element) =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent?.trim());

const SHELLS = ["react", "svelte"] as const;

const PACE: RadioOption[] = [
  { value: "slow", label: "Slow", detail: "One step at a time" },
  { value: "steady", label: "Steady" },
  { value: "fast", label: "Fast" },
];

describe.each(SHELLS)("%s RadioGroup", (shell) => {
  type Props = Partial<RadioGroupProps> & { class?: string };
  const setup = (props: Props = {}) => {
    const all = { label: "Pace", name: "pace", options: PACE, ...props };
    const { class: className, ...rest } = all;
    const mounted =
      shell === "react"
        ? react(
            (p: typeof rest) => (
              <form>
                <RadioGroup className={className} {...p} />
              </form>
            ),
            rest,
          )
        : svelte(FormsRadioGroup, all);
    const form = mounted.el.querySelector("form")!;
    return { ...mounted, form, radio: (value: string) => radios(form).find((r) => r.value === value)! };
  };

  it("is a named fieldset of native radios that share one name", () => {
    const { form } = setup();
    const fieldset = form.querySelector("fieldset")!;
    expect(fieldset.querySelector("legend")?.textContent?.trim()).toBe("Pace");
    expect(radios(form).map((r) => `${r.name}=${r.value}`)).toEqual(["pace=slow", "pace=steady", "pace=fast"]);
    expect([...form.querySelectorAll("[data-part=label]")].map((n) => n.textContent?.trim())).toEqual([
      "Pace",
      "Slow",
      "Steady",
      "Fast",
    ]);
    expect(form.querySelector("[data-part=detail]")?.textContent).toBe("One step at a time");
    expect(chosen(form)).toBeUndefined();
    expect(new FormData(form).get("pace")).toBeNull();
  });
  it("uncontrolled: starts from defaultValue, a click chooses, and the form carries the value", () => {
    const onChange = vi.fn();
    const { form, radio } = setup({ defaultValue: "steady", onChange });
    expect(chosen(form)).toBe("steady");
    expect(new FormData(form).get("pace")).toBe("steady");
    click(radio("fast"));
    expect(radio("fast").checked).toBe(true);
    expect(radio("steady").checked).toBe(false);
    expect(new FormData(form).get("pace")).toBe("fast");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("fast");
  });
  it("controlled: reports the choice and follows the value it is given", () => {
    const onChange = vi.fn();
    const { form, radio, set } = setup({ value: "slow", onChange });
    expect(chosen(form)).toBe("slow");
    click(radio("steady"));
    expect(onChange).toHaveBeenCalledWith("steady");
    // React holds a controlled radio where the prop says until the parent answers
    if (shell === "react") expect(chosen(form)).toBe("slow");
    set({ value: "fast" });
    expect(chosen(form)).toBe("fast");
    expect(new FormData(form).get("pace")).toBe("fast");
  });
  it("a disabled option cannot be chosen; a disabled group disables its fieldset", () => {
    const onChange = vi.fn();
    const options = PACE.map((o) => ({ ...o, disabled: o.value === "fast" }));
    const { form, radio, set } = setup({ options, defaultValue: "slow", onChange });
    expect(radios(form).map((r) => r.disabled)).toEqual([false, false, true]);
    click(radio("fast"));
    expect(chosen(form)).toBe("slow");
    expect(onChange).not.toHaveBeenCalled();
    expect(form.querySelector("fieldset")!.disabled).toBe(false);
    set({ disabled: true });
    expect(form.querySelector("fieldset")!.disabled).toBe(true);
  });
  it("required marks the label and makes the radios required; hint and error describe the group", () => {
    const { form, set } = setup({ required: true, hint: "Applies to new runs", class: "max-w-sm" });
    const fieldset = form.querySelector("fieldset")!;
    expect(tokens(fieldset)).toContain("max-w-sm");
    expect(form.querySelector("legend [data-part=required] .sr-only")?.textContent).toBe(" required");
    expect(radios(form).every((r) => r.required)).toBe(true);
    expect(described(fieldset)).toEqual(["Applies to new runs"]);
    set({ error: "Choose a pace" });
    expect(described(fieldset)).toEqual(["Choose a pace"]);
    expect(form.querySelector('[role="alert"]')?.textContent?.trim()).toBe("Choose a pace");
  });
  it("lays out in a column, or in a row when asked", () => {
    expect(tokens(setup().form.querySelector("[data-part=body]"))).toContain("flex-col");
    expect(tokens(setup({ orientation: "horizontal" }).form.querySelector("[data-part=body]"))).toContain("flex-wrap");
  });
});

describe("react Radio", () => {
  it("forwards native attributes, keeps the native onChange and draws its mark", () => {
    const onChange = vi.fn();
    const { el } = react(() => (
      <form>
        <Radio name="env" value="staging" defaultChecked required aria-describedby="why" onChange={onChange}>
          Staging
        </Radio>
        <Radio name="env" value="prod" className="gap-3">
          Production
        </Radio>
      </form>
    ));
    const [staging, prod] = radios(el);
    expect(staging.required).toBe(true);
    expect(staging.getAttribute("aria-describedby")).toBe("why");
    expect(new FormData(el.querySelector("form")!).get("env")).toBe("staging");
    click(prod);
    expect(new FormData(el.querySelector("form")!).get("env")).toBe("prod");
    expect(tokens(prod.closest("label"))).toContain("gap-3");
    // the frame follows the input, and holds the square that is the mark
    expect(tokens(prod.nextElementSibling)).toContain("peer-checked:*:scale-100");
    expect(prod.nextElementSibling!.children).toHaveLength(1);
    click(staging);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].target).toBe(staging);
  });
});

describe.each(SHELLS)("%s Fieldset", (shell) => {
  type Props = Omit<FieldsetProps, "children" | "className" | "label"> & { label?: string; class?: string };
  const setup = (props: Props = {}) => {
    const all = { label: "Checks", ...props };
    const { class: className, ...rest } = all;
    const mounted =
      shell === "react"
        ? react(
            (p: typeof rest) => (
              <Fieldset className={className} {...p}>
                <Checkbox name="lint">Lint</Checkbox>
                <Checkbox name="test">Test</Checkbox>
              </Fieldset>
            ),
            rest,
          )
        : svelte(FormsFieldset, all);
    return { ...mounted, fieldset: mounted.el.querySelector("fieldset")! };
  };

  it("names the group with a legend and holds the controls in its body", () => {
    const { fieldset } = setup();
    expect(fieldset.querySelector("legend[data-part=label]")?.textContent?.trim()).toBe("Checks");
    expect(fieldset.querySelectorAll("[data-part=body] input[type=checkbox]")).toHaveLength(2);
    expect(fieldset.hasAttribute("aria-describedby")).toBe(false);
    expect(fieldset.querySelector("[data-part=required]")).toBeNull();
  });
  it("describes the group with the hint, then with the error when one appears", () => {
    const { fieldset, set } = setup({ hint: "Run before merge" });
    expect(described(fieldset)).toEqual(["Run before merge"]);
    expect(fieldset.querySelector('[role="alert"]')).toBeNull();
    set({ error: "Pick at least one" });
    expect(described(fieldset)).toEqual(["Pick at least one"]);
    const alert = fieldset.querySelector('[role="alert"]')!;
    expect(alert.getAttribute("data-part")).toBe("error");
    expect(alert.id).toBe(fieldset.getAttribute("aria-describedby"));
    expect(fieldset.querySelector("[data-part=hint]")).toBeNull();
    set({ error: undefined, hint: undefined });
    expect(fieldset.hasAttribute("aria-describedby")).toBe(false);
  });
  it("keeps a description the consumer gave, and forwards native attributes", () => {
    const { fieldset } = setup({
      hint: "Run before merge",
      "aria-describedby": "policy",
      id: "checks",
      disabled: true,
    });
    expect(fieldset.getAttribute("aria-describedby")).toMatch(/^policy \S+$/);
    expect(fieldset.id).toBe("checks");
    expect(fieldset.disabled).toBe(true);
  });
  it("required shows the mark without touching the controls; class lands on the fieldset", () => {
    const { fieldset } = setup({ required: true, class: "max-w-sm" });
    expect(fieldset.querySelector("legend [data-part=required]")?.textContent).toBe("* required");
    expect([...fieldset.querySelectorAll("input")].some((i) => i.required)).toBe(false);
    expect(tokens(fieldset)).toContain("max-w-sm");
  });
});

describe.each(SHELLS)("%s Field", (shell) => {
  type Props = Omit<FieldProps, "children" | "label" | "className"> & {
    label?: string;
    control?: "input" | "select" | "switch";
    controlId?: string;
    describedby?: string;
  };
  const setup = (props: Props = {}) => {
    const all = { label: "Branch", ...props };
    const mounted =
      shell === "react"
        ? react(
            ({ control, controlId, describedby, ...field }: typeof all) => (
              <Field {...field}>
                {control === "select" ? (
                  <Select name="branch">
                    <option>main</option>
                  </Select>
                ) : control === "switch" ? (
                  <Switch name="live">Live</Switch>
                ) : (
                  <Input name="branch" id={controlId} aria-describedby={describedby} />
                )}
              </Field>
            ),
            all,
          )
        : svelte(FormsField, all);
    const control = () => mounted.el.querySelector<HTMLInputElement | HTMLSelectElement>("input, select")!;
    return { ...mounted, control, label: mounted.el.querySelector<HTMLLabelElement>("label[data-part=label]")! };
  };

  it("the control's name is the label only; the hint describes it instead", () => {
    const { el, control, label } = setup({ hint: "Without the remote prefix" });
    expect([...control().labels!]).toEqual([label]);
    expect(label.textContent?.trim()).toBe("Branch");
    expect(label.contains(el.querySelector("[data-part=hint]"))).toBe(false);
    expect(label.contains(control())).toBe(false);
    expect(control().hasAttribute("aria-labelledby")).toBe(false);
    expect(described(control())).toEqual(["Without the remote prefix"]);
  });
  it("describes the control with the error when one appears, and announces it", () => {
    const { el, control, set } = setup({ hint: "Without the remote prefix" });
    set({ error: "No such branch" });
    expect(described(control())).toEqual(["No such branch"]);
    const alert = el.querySelector('[role="alert"]')!;
    expect(alert.getAttribute("data-part")).toBe("error");
    expect(el.querySelector("[data-part=hint]")).toBeNull();
    set({ error: undefined });
    expect(described(control())).toEqual(["Without the remote prefix"]);
    set({ hint: undefined });
    expect(control().hasAttribute("aria-describedby")).toBe(false);
  });
  it("keeps the control's own id and descriptions, and points the label at that id", () => {
    document.body.insertAdjacentHTML("beforeend", '<p id="policy">Protected</p>');
    const { control, label } = setup({ hint: "Without the remote prefix", controlId: "branch", describedby: "policy" });
    expect(control().id).toBe("branch");
    expect(label.htmlFor).toBe("branch");
    expect(described(control())).toEqual(["Protected", "Without the remote prefix"]);
  });
  it("required shows the mark and leaves the control's own attribute alone", () => {
    const { control, label } = setup({ required: true });
    expect(label.querySelector("[data-part=required] [aria-hidden=true]")?.textContent).toBe("*");
    expect(label.textContent?.replace(/\s+/g, " ").trim()).toBe("Branch* required");
    expect(control().required).toBe(false);
  });
  it("follows the control when it is replaced", async () => {
    const { control, label, set } = setup({ hint: "Without the remote prefix" });
    const before = control();
    set({ control: "select" });
    await settle();
    expect(control()).not.toBe(before);
    expect(control().tagName).toBe("SELECT");
    expect([...control().labels!]).toEqual([label]);
    expect(described(control())).toEqual(["Without the remote prefix"]);
  });
  it("labels a Switch without nesting a label in a label", () => {
    const { el, control, label } = setup({ control: "switch", hint: "Shown to everyone" });
    expect(el.querySelector("label label")).toBeNull();
    expect([...control().labels!]).toEqual([label, control().closest("label")]);
    expect(described(control())).toEqual(["Shown to everyone"]);
  });
});

describe.each(SHELLS)("%s Choice", (shell) => {
  const setup = () => {
    const { el } =
      shell === "react"
        ? react(() => (
            <form>
              <Choice name="plan" value="solo" title="Solo" description="One agent at a time" defaultChecked />
              <Choice name="plan" value="crew" title="Crew" description="Up to eight in parallel" />
              <Choice name="plan" value="fleet" title="Fleet" disabled />
              <Choice
                type="checkbox"
                name="extras"
                value="review"
                title="Review"
                description="A second agent reads the diff"
              />
              <Choice
                type="checkbox"
                name="extras"
                value="deploy"
                title="Deploy"
                defaultChecked
                required
                aria-describedby="why"
              />
            </form>
          ))
        : svelte(FormsChoice);
    const form = el.querySelector("form")!;
    const input = (value: string) => form.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;
    return { form, input };
  };

  it("radio cards sharing a name are one choice in the form", () => {
    const { form, input } = setup();
    expect(input("solo").type).toBe("radio");
    expect(new FormData(form).get("plan")).toBe("solo");
    click(input("crew"));
    expect(input("solo").checked).toBe(false);
    expect(new FormData(form).get("plan")).toBe("crew");
    click(input("fleet"));
    expect(new FormData(form).get("plan")).toBe("crew");
  });
  it("checkbox cards are independent, and native attributes reach the input", () => {
    const { form, input } = setup();
    expect(input("deploy").type).toBe("checkbox");
    expect(new FormData(form).getAll("extras")).toEqual(["deploy"]);
    click(input("review"));
    expect(new FormData(form).getAll("extras")).toEqual(["review", "deploy"]);
    click(input("deploy"));
    expect(new FormData(form).getAll("extras")).toEqual(["review"]);
    expect(input("deploy").required).toBe(true);
    expect(input("deploy").getAttribute("aria-describedby")).toBe("why");
  });
  it("the whole card is the label; title and description are parts, and the mark matches the type", () => {
    const { input } = setup();
    const card = input("solo").closest("label")!;
    expect(tokens(card)).toContain("has-checked:border-ink");
    expect(card.querySelector("[data-part=title]")?.textContent).toBe("Solo");
    expect(card.querySelector("[data-part=description]")?.textContent).toBe("One agent at a time");
    expect(input("fleet").closest("label")!.querySelector("[data-part=description]")).toBeNull();
    // a radio card draws the square, a checkbox card the tick
    expect(input("solo").nextElementSibling!.querySelector("svg")).toBeNull();
    expect(tokens(input("solo").nextElementSibling)).toContain("peer-checked:*:scale-100");
    expect(input("review").nextElementSibling!.querySelector("svg path")).not.toBeNull();
    expect(tokens(input("review").nextElementSibling)).toContain("peer-checked:bg-ink");
  });
});

const RANGE = [
  { value: "1h", label: "1h" },
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d", disabled: true },
];

describe.each(SHELLS)("%s Segmented", (shell) => {
  type Props = Partial<SegmentedProps> & { class?: string };
  const setup = (props: Props = {}) => {
    const all = { label: "Range", name: "range", options: RANGE, ...props };
    const { class: className, ...rest } = all;
    const mounted =
      shell === "react"
        ? react(
            (p: typeof rest) => (
              <form>
                <Segmented className={className} {...p} />
              </form>
            ),
            rest,
          )
        : svelte(FormsSegmented, all);
    const form = mounted.el.querySelector("form")!;
    return { ...mounted, form, radio: (value: string) => radios(form).find((r) => r.value === value)! };
  };

  it("is a fieldset of native radios named by a legend that is not shown", () => {
    const { form } = setup({ id: "range", class: "w-full" });
    const fieldset = form.querySelector("fieldset")!;
    expect(fieldset.id).toBe("range");
    expect(tokens(fieldset)).toContain("w-full");
    expect(fieldset.querySelector("legend")?.textContent).toBe("Range");
    expect(tokens(fieldset.querySelector("legend"))).toContain("sr-only");
    expect(radios(form).map((r) => `${r.name}=${r.value}`)).toEqual(["range=1h", "range=24h", "range=7d"]);
    expect(radios(form).map((r) => r.closest("label")!.textContent?.trim())).toEqual(["1h", "24h", "7d"]);
  });
  it("uncontrolled: a click changes the value in the form and reports it", () => {
    const onChange = vi.fn();
    const { form, radio } = setup({ defaultValue: "1h", onChange });
    expect(new FormData(form).get("range")).toBe("1h");
    click(radio("24h"));
    expect(chosen(form)).toBe("24h");
    expect(new FormData(form).get("range")).toBe("24h");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("24h");
  });
  it("controlled: follows the value it is given", () => {
    const onChange = vi.fn();
    const { form, radio, set } = setup({ value: "1h", onChange });
    click(radio("24h"));
    expect(onChange).toHaveBeenCalledWith("24h");
    if (shell === "react") expect(chosen(form)).toBe("1h");
    set({ value: "24h" });
    expect(chosen(form)).toBe("24h");
    set({ value: "1h" });
    expect(chosen(form)).toBe("1h");
  });
  it("a disabled cell cannot be chosen; size sets the cell height", () => {
    const onChange = vi.fn();
    const { form, radio } = setup({ defaultValue: "1h", onChange, size: "sm" });
    expect(radio("7d").disabled).toBe(true);
    click(radio("7d"));
    expect(chosen(form)).toBe("1h");
    expect(onChange).not.toHaveBeenCalled();
    expect(tokens(radio("1h").closest("label"))).toContain("h-7");
    expect(tokens(setup().radio("1h").closest("label"))).toContain("h-9");
  });
});

describe("svelte bind:value", () => {
  it("RadioGroup and Segmented write the reader's choice back to the bound variable", () => {
    const { el } = svelte(FormsBound);
    const out = () => el.querySelector("output")!.textContent;
    expect(out()).toBe("none/a");
    click(el.querySelector('input[name="pace"][value="b"]'));
    expect(out()).toBe("b/a");
    click(el.querySelector('input[name="range"][value="b"]'));
    expect(out()).toBe("b/b");
    expect(el.querySelector<HTMLInputElement>('input[name="range"][value="a"]')!.checked).toBe(false);
  });
});

describe.each(SHELLS)("%s InputGroup", (shell) => {
  type Props = { bare?: boolean; invalid?: boolean; size?: "sm" | "md" };
  const setup = (props: Props = {}) => {
    const mounted =
      shell === "react"
        ? react(
            ({ bare, ...p }: Props) => (
              <InputGroup
                id="amount"
                data-testid="group"
                className="max-w-64"
                {...p}
                start={bare ? undefined : <span>$</span>}
                end={bare ? undefined : <button type="button">Go</button>}
              >
                <input className={inputGroupControlClass()} name="amount" />
              </InputGroup>
            ),
            props,
          )
        : svelte(FormsInputGroup, props);
    return { ...mounted, group: mounted.el.querySelector<HTMLElement>("[data-testid=group]")! };
  };

  it("draws one frame that carries the control's focus ring, with the addons either side of the control", () => {
    const { group } = setup();
    expect(tokens(group)).toEqual(
      expect.arrayContaining([
        "border",
        "border-line",
        "has-[:is(input,textarea,select):focus-visible]:focus-ring",
        "max-w-64",
      ]),
    );
    expect(group.id).toBe("amount");
    expect([...group.children].map((c) => c.getAttribute("data-part") ?? c.tagName)).toEqual([
      "addon",
      "INPUT",
      "addon",
    ]);
    expect(group.firstElementChild!.textContent).toBe("$");
    expect(group.lastElementChild!.querySelector("button")?.textContent).toBe("Go");
    // the control itself is bare: the frame is the group's
    expect(tokens(group.querySelector("input"))).not.toContain("border");
  });
  it("invalid turns the frame to the fail tone; size changes its height", () => {
    const { group, set } = setup();
    set({ invalid: true });
    expect(tokens(group)).toContain("border-fail");
    expect(tokens(group)).not.toContain("border-line");
    set({ invalid: false, size: "sm" });
    expect(tokens(group)).toEqual(expect.arrayContaining(["border-line", "min-h-7"]));
  });
  it("renders no empty addon", () => {
    const { group } = setup({ bare: true });
    expect([...group.children].map((c) => c.tagName)).toEqual(["INPUT"]);
  });
});

describe.each(SHELLS)("%s Input, Textarea and Select", (shell) => {
  type Props = { invalid?: boolean; ariaInvalid?: "true" | "false"; autosize?: boolean };
  const setup = (props: Props = {}) => {
    const mounted =
      shell === "react"
        ? react(
            ({ invalid, ariaInvalid, autosize }: Props) => (
              <form>
                <Input name="title" required aria-label="Title" aria-invalid={ariaInvalid} invalid={invalid} />
                <Textarea
                  name="notes"
                  required
                  aria-label="Notes"
                  aria-invalid={ariaInvalid}
                  invalid={invalid}
                  autosize={autosize}
                />
                <Select name="branch" required aria-label="Branch" aria-invalid={ariaInvalid} invalid={invalid}>
                  <option>main</option>
                </Select>
              </form>
            ),
            props,
          )
        : svelte(FormsControls, props);
    const form = mounted.el.querySelector("form")!;
    const controls = () => [...form.querySelectorAll<HTMLInputElement>("input, textarea, select")];
    return { ...mounted, form, controls };
  };

  it("forward name, required and aria-label to the native control", () => {
    const { form, controls } = setup();
    expect(controls().map((c) => `${c.tagName.toLowerCase()} ${c.name} ${c.getAttribute("aria-label")}`)).toEqual([
      "input title Title",
      "textarea notes Notes",
      "select branch Branch",
    ]);
    expect(controls().every((c) => c.required)).toBe(true);
    expect([...new FormData(form).keys()]).toEqual(["title", "notes", "branch"]);
  });
  it("have no aria-invalid unless asked", () => {
    const { controls } = setup();
    expect(controls().map((c) => c.getAttribute("aria-invalid"))).toEqual([null, null, null]);
  });
  it("a consumer's own aria-invalid survives", () => {
    const { controls, set } = setup({ ariaInvalid: "true" });
    expect(controls().map((c) => c.getAttribute("aria-invalid"))).toEqual(["true", "true", "true"]);
    set({ ariaInvalid: "false" });
    expect(controls().map((c) => c.getAttribute("aria-invalid"))).toEqual(["false", "false", "false"]);
  });
  it("the invalid prop sets it, and wins over a consumer's false", () => {
    const { controls, set } = setup({ invalid: true });
    expect(controls().map((c) => c.getAttribute("aria-invalid"))).toEqual(["true", "true", "true"]);
    expect(controls().every((c) => tokens(c).includes("border-fail"))).toBe(true);
    set({ ariaInvalid: "false" });
    expect(controls().map((c) => c.getAttribute("aria-invalid"))).toEqual(["true", "true", "true"]);
    set({ invalid: false });
    expect(controls().map((c) => c.getAttribute("aria-invalid"))).toEqual(["false", "false", "false"]);
  });
  it("Textarea autosize: one row that sizes itself, instead of the fixed box", () => {
    const { form, set } = setup();
    const area = form.querySelector("textarea")!;
    expect(tokens(area)).toContain("min-h-20");
    expect(tokens(area)).not.toContain("field-sizing-content");
    expect(area.hasAttribute("rows")).toBe(false);
    set({ autosize: true });
    expect(tokens(area)).toEqual(expect.arrayContaining(["field-sizing-content", "min-h-9", "max-h-48"]));
    expect(tokens(area)).not.toContain("min-h-20");
    expect(area.getAttribute("rows")).toBe("1");
  });
});

describe("react refs", () => {
  // This block is also the type-level test: before the props were built from ComponentProps<"input"> and friends,
  // every `ref=` below was a compile error ("Property 'ref' does not exist"), so `tsc` over tests/ failed.
  it("every control that wraps a native element hands that element to a ref", () => {
    const input = createRef<HTMLInputElement>();
    const area = createRef<HTMLTextAreaElement>();
    const select = createRef<HTMLSelectElement>();
    const box = createRef<HTMLInputElement>();
    const sw = createRef<HTMLInputElement>();
    const radio = createRef<HTMLInputElement>();
    const choice = createRef<HTMLInputElement>();
    const fieldset = createRef<HTMLFieldSetElement>();
    const group = createRef<HTMLDivElement>();
    react(() => (
      <Fieldset label="All" ref={fieldset}>
        <Input ref={input} aria-label="Input" />
        <Textarea ref={area} aria-label="Textarea" />
        <Select ref={select} aria-label="Select" />
        <Checkbox ref={box}>Checkbox</Checkbox>
        <Switch ref={sw}>Switch</Switch>
        <Radio ref={radio}>Radio</Radio>
        <Choice ref={choice} title="Choice" />
        <InputGroup ref={group}>
          <input className={inputGroupControlClass()} aria-label="Bare" />
        </InputGroup>
      </Fieldset>
    ));
    expect(input.current).toBeInstanceOf(HTMLInputElement);
    expect(area.current).toBeInstanceOf(HTMLTextAreaElement);
    expect(select.current).toBeInstanceOf(HTMLSelectElement);
    expect(box.current?.type).toBe("checkbox");
    expect(sw.current?.getAttribute("role")).toBe("switch");
    expect(radio.current?.type).toBe("radio");
    expect(choice.current?.type).toBe("radio");
    expect(fieldset.current).toBeInstanceOf(HTMLFieldSetElement);
    expect(group.current?.querySelector("input")).not.toBeNull();
  });
  it("Textarea is still importable from the input file", () => {
    expect(TextareaFromInput).toBe(Textarea);
  });
});
