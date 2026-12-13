// The pure half of the schema form: a JSON-Schema subset in, fields out, and the one place where what a control holds
// becomes the answer an agent receives. Error messages are data a person reads, so they are asserted literally.
import { describe, expect, it } from "vitest";
import {
  readSchemaValue,
  readSchemaValues,
  schemaFields,
  type MultiselectField,
  type NumberField,
  type SchemaField,
  type SchemaRaw,
  type SchemaValue,
  type SelectField,
  type TextField,
} from "../src/core/ui/schema-fields";

// A zone with a daylight-saving offset, so "local wall time" is visibly not UTC wherever the suite runs.
process.env.TZ = "America/New_York";

const text = (extra: Partial<TextField> = {}): TextField => ({
  type: "text",
  key: "t",
  label: "T",
  required: false,
  ...extra,
});
const number = (extra: Partial<NumberField> = {}): NumberField => ({
  type: "number",
  key: "n",
  label: "N",
  required: false,
  integer: false,
  ...extra,
});
const select = (extra: Partial<SelectField> = {}): SelectField => ({
  type: "select",
  key: "s",
  label: "S",
  required: false,
  options: [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ],
  ...extra,
});
const multi = (extra: Partial<MultiselectField> = {}): MultiselectField => ({
  type: "multiselect",
  key: "m",
  label: "M",
  required: false,
  options: [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
    { value: "c", label: "C" },
  ],
  ...extra,
});
const OTHER = { key: "x_custom", label: "Other", detail: "Type your own answer" };

/** The request of notes 02 §5.2: one field of each kind. */
const RELEASE = {
  type: "object",
  title: "Release options",
  properties: {
    channel: {
      type: "string",
      title: "Channel",
      oneOf: [
        { const: "stable", title: "Stable" },
        { const: "beta", title: "Beta", description: "Pre-release" },
      ],
      default: "stable",
    },
    branch: { type: "string", title: "Branch", enum: ["main", "release"] },
    notes: { type: "string", title: "Release notes", maxLength: 500 },
    contact: { type: "string", format: "email" },
    retries: { type: "integer", minimum: 0, maximum: 5, default: 1 },
    ratio: { type: "number", minimum: 0, maximum: 1 },
    dryRun: { type: "boolean", title: "Dry run", default: true },
    targets: {
      type: "array",
      title: "Targets",
      minItems: 1,
      items: {
        anyOf: [
          { const: "npm", title: "npm" },
          { const: "docker", title: "Docker" },
        ],
      },
      default: ["npm"],
    },
    labels: { type: "array", items: { type: "string", enum: ["bug", "feature"] } },
  },
  required: ["channel", "targets"],
};

describe("schemaFields", () => {
  it("maps one field of each kind, in the schema's key order, with labels, details, defaults and constraints", () => {
    expect(schemaFields(RELEASE)).toEqual([
      {
        type: "select",
        key: "channel",
        label: "Channel",
        required: true,
        options: [
          { value: "stable", label: "Stable" },
          { value: "beta", label: "Beta", detail: "Pre-release" },
        ],
        default: "stable",
      },
      {
        type: "select",
        key: "branch",
        label: "Branch",
        required: false,
        options: [
          { value: "main", label: "main" },
          { value: "release", label: "release" },
        ],
      },
      { type: "text", key: "notes", label: "Release notes", required: false, maxLength: 500 },
      { type: "text", key: "contact", label: "contact", required: false, format: "email" },
      { type: "number", key: "retries", label: "retries", required: false, integer: true, min: 0, max: 5, default: 1 },
      { type: "number", key: "ratio", label: "ratio", required: false, integer: false, min: 0, max: 1 },
      { type: "boolean", key: "dryRun", label: "Dry run", required: false, default: true },
      {
        type: "multiselect",
        key: "targets",
        label: "Targets",
        required: true,
        options: [
          { value: "npm", label: "npm" },
          { value: "docker", label: "Docker" },
        ],
        minItems: 1,
        default: ["npm"],
      },
      {
        type: "multiselect",
        key: "labels",
        label: "labels",
        required: false,
        options: [
          { value: "bug", label: "bug" },
          { value: "feature", label: "feature" },
        ],
      },
    ]);
  });

  it("reads every string constraint and the description", () => {
    const [field] = schemaFields({
      properties: {
        code: {
          type: "string",
          description: "Six letters",
          minLength: 2,
          maxLength: 6,
          pattern: "^[a-z]+$",
          default: "ab",
        },
      },
      required: ["code"],
    });
    expect(field).toEqual({
      type: "text",
      key: "code",
      label: "code",
      detail: "Six letters",
      required: true,
      minLength: 2,
      maxLength: 6,
      pattern: "^[a-z]+$",
      default: "ab",
    });
    const formats = schemaFields({
      properties: Object.fromEntries(
        ["email", "uri", "date", "date-time", "password"].map((format) => [format, { type: "string", format }]),
      ),
    });
    expect(formats.map((f) => (f as TextField).format)).toEqual(["email", "uri", "date", "date-time", undefined]);
  });

  it("gives [] for anything that is not an object schema with properties, and never throws", () => {
    const hostile = new Proxy(
      {},
      {
        get() {
          throw new Error("no");
        },
      },
    );
    for (const schema of [
      undefined,
      null,
      0,
      "x",
      true,
      [],
      [{ properties: {} }],
      {},
      { type: "object" },
      { properties: null },
      { properties: [] },
      { properties: "x" },
      { type: "array", properties: { a: { type: "string" } } },
      hostile,
    ])
      expect(schemaFields(schema)).toEqual([]);
    expect(schemaFields({ type: null, properties: {} })).toEqual([]);
    expect(schemaFields({ properties: { a: { type: "boolean" } }, required: "a" })).toEqual([
      { type: "boolean", key: "a", label: "a", required: false },
    ]);
  });

  it("turns a property it cannot draw into an unsupported field that says why", () => {
    const throwing = Object.defineProperty({ type: "string" }, "title", {
      enumerable: true,
      get() {
        throw new Error("no");
      },
    });
    const fields = schemaFields({
      properties: {
        nested: { type: "object", title: "Nested", properties: {} },
        future: { type: "_vendor" },
        untyped: { title: "No type" },
        nothing: null,
        text: "string",
        badChoices: { type: "string", oneOf: [{ const: 1, title: "One" }] },
        badEnum: { type: "string", enum: ["a", 2] },
        onlyBlank: { type: "string", enum: [""] },
        noItems: { type: "array" },
        freeList: { type: "array", items: { type: "string" } },
        numberList: { type: "array", items: { type: "number", enum: [1, 2] } },
        emptyList: { type: "array", items: { enum: [] } },
        throwing,
      },
      required: ["nested", "throwing"],
    });
    expect(fields.map((f) => f.type)).toEqual(Array.from({ length: 13 }, () => "unsupported"));
    expect(Object.fromEntries(fields.map((f) => [f.key, "reason" in f && f.reason]))).toEqual({
      nested: 'Fields of type "object" cannot be shown here.',
      future: 'Fields of type "_vendor" cannot be shown here.',
      untyped: "This field does not say what kind of answer it takes.",
      nothing: "This field has no definition.",
      text: "This field has no definition.",
      badChoices: "The choices of this field could not be read.",
      badEnum: "The choices of this field could not be read.",
      onlyBlank: "This field has no choices.",
      noItems: "This list does not say what can be chosen.",
      freeList: "This list has no choices.",
      numberList: "This list holds something other than choices, which cannot be shown here.",
      emptyList: "This list has no choices.",
      throwing: "This field could not be read.",
    });
    expect(fields[0]).toMatchObject({ label: "Nested", required: true });
    expect(fields[2]).toMatchObject({ label: "No type", required: false });
    expect(fields[12]).toMatchObject({ label: "throwing", required: true });
  });

  it("drops a default of the wrong type and a default that is not among the options", () => {
    const fields = schemaFields({
      properties: {
        t: { type: "string", default: 5 },
        n: { type: "number", default: "5" },
        nan: { type: "number", default: NaN },
        i: { type: "integer", default: 1.5 },
        b: { type: "boolean", default: "true" },
        s: { type: "string", enum: ["a", "b"], default: "c" },
        m: { type: "array", items: { enum: ["a", "b"] }, default: ["b", "zzz", 4, "a"] },
        m2: { type: "array", items: { enum: ["a", "b"] }, default: "a" },
        m3: { type: "array", items: { enum: ["a", "b"] }, default: ["zzz"] },
      },
    });
    for (const key of ["t", "n", "nan", "i", "b", "s", "m2", "m3"])
      expect(fields.find((f) => f.key === key)).not.toHaveProperty("default");
    // what is kept is in the order of the options, not of the default
    expect(fields.find((f) => f.key === "m")).toHaveProperty("default", ["a", "b"]);
  });

  it("drops constraints that are not usable numbers, and null means absent everywhere", () => {
    const fields = schemaFields({
      properties: {
        t: {
          type: "string",
          title: null,
          description: null,
          minLength: -1,
          maxLength: 2.5,
          pattern: null,
          format: null,
        },
        n: { type: "number", minimum: "0", maximum: Infinity, default: null },
        m: { type: "array", items: { enum: ["a"] }, minItems: null, maxItems: "3", default: null },
        s: { type: "string", enum: null, oneOf: null, default: null },
      },
      required: null,
    });
    expect(fields).toEqual([
      { type: "text", key: "t", label: "t", required: false },
      { type: "number", key: "n", label: "n", required: false, integer: false },
      { type: "multiselect", key: "m", label: "m", required: false, options: [{ value: "a", label: "a" }] },
      { type: "text", key: "s", label: "s", required: false },
    ]);
  });

  it("choices: oneOf wins over enum, an empty list is no list, duplicates and the empty string are not choices", () => {
    const fields = schemaFields({
      properties: {
        both: { type: "string", enum: ["x"], oneOf: [{ const: "a", title: "A" }] },
        emptyOneOf: { type: "string", enum: ["x", "y"], oneOf: [] },
        emptyEnum: { type: "string", enum: [] },
        dupes: { type: "string", enum: ["a", "", "a", "b"] },
        untitled: { type: "string", oneOf: [{ const: "a" }, { const: "b", title: "" }] },
        titledDupes: {
          type: "string",
          oneOf: [
            { const: "a", title: "First" },
            { const: "", title: "Blank" },
            { const: "a", title: "Again" },
          ],
        },
        bothItems: { type: "array", items: { type: "string", enum: ["x"], anyOf: [{ const: "a", title: "A" }] } },
      },
    });
    const options = (key: string) => (fields.find((f) => f.key === key) as SelectField).options;
    expect(options("both")).toEqual([{ value: "a", label: "A" }]);
    expect(options("emptyOneOf").map((o) => o.value)).toEqual(["x", "y"]);
    expect(fields.find((f) => f.key === "emptyEnum")).toEqual({
      type: "text",
      key: "emptyEnum",
      label: "emptyEnum",
      required: false,
    });
    expect(options("dupes").map((o) => o.value)).toEqual(["a", "b"]);
    expect(options("untitled")).toEqual([
      { value: "a", label: "a" },
      { value: "b", label: "b" },
    ]);
    expect(options("titledDupes")).toEqual([{ value: "a", label: "First" }]);
    expect(options("bothItems")).toEqual([{ value: "a", label: "A" }]);
  });

  it("uses legacy enumNames as labels only when the list has the same length", () => {
    const fields = schemaFields({
      properties: {
        fit: { type: "string", enum: ["s", "m"], enumNames: ["Small", "Medium"] },
        short: { type: "string", enum: ["s", "m"], enumNames: ["Small"] },
        list: { type: "array", items: { type: "string", enum: ["s", "m"], enumNames: ["Small", "Medium"] } },
      },
    });
    const labels = (key: string) => (fields.find((f) => f.key === key) as SelectField).options.map((o) => o.label);
    expect(labels("fit")).toEqual(["Small", "Medium"]);
    expect(labels("short")).toEqual(["s", "m"]);
    expect(labels("list")).toEqual(["Small", "Medium"]);
  });

  it("keeps the key order of the JSON text and survives keys that are special in JavaScript", () => {
    const schema = JSON.parse(
      '{"properties":{"zeta":{"type":"string"},"__proto__":{"type":"boolean"},"constructor":{"type":"number"},"length":{"type":"string"},"alpha":{"type":"string"}},"required":["__proto__"]}',
    );
    const fields = schemaFields(schema);
    expect(fields.map((f) => f.key)).toEqual(["zeta", "__proto__", "constructor", "length", "alpha"]);
    expect(fields[1]).toEqual({ type: "boolean", key: "__proto__", label: "__proto__", required: true });
    expect(fields[2]).toMatchObject({ type: "number", required: false });
  });

  it("reads the form Claude builds for a multiple-choice question as four plain fields", () => {
    const fields = schemaFields({
      type: "object",
      properties: {
        question_0: {
          type: "string",
          title: "Library",
          oneOf: [
            { const: "date-fns", title: "date-fns", description: "Small and modular", _meta: { x: 1 } },
            { const: "dayjs", title: "dayjs" },
          ],
        },
        question_0_custom: { type: "string", title: "Other", description: "Type your own answer" },
        question_1: {
          type: "array",
          title: "Targets",
          description: "Which targets?",
          items: { anyOf: [{ const: "web", title: "web" }] },
        },
        question_1_custom: { type: "string", title: "Other" },
      },
    });
    expect(fields.map((f) => [f.type, f.key, f.required])).toEqual([
      ["select", "question_0", false],
      ["text", "question_0_custom", false],
      ["multiselect", "question_1", false],
      ["text", "question_1_custom", false],
    ]);
    expect(fields[0]).toMatchObject({
      options: [{ value: "date-fns", label: "date-fns", detail: "Small and modular" }, {}],
    });
    expect(fields[2]).toMatchObject({ label: "Targets", detail: "Which targets?" });
  });
});

const read = (field: SchemaField, value: SchemaRaw["value"], extra: Partial<SchemaRaw> = {}) =>
  readSchemaValue(field, { value, ...extra });

describe("readSchemaValue: text", () => {
  it("omits an empty optional answer and asks for a required one; spaces alone are empty", () => {
    expect(read(text(), "")).toEqual({ values: {} });
    expect(read(text(), "   \n")).toEqual({ values: {} });
    expect(read(text({ required: true }), "")).toEqual({ values: {}, error: "Enter an answer" });
    expect(read(text({ required: true }), "  ")).toEqual({ values: {}, error: "Enter an answer" });
  });
  it("keeps the spaces of a plain answer", () => {
    expect(read(text(), "  two words ")).toEqual({ values: { t: "  two words " } });
  });
  it("counts length in code points, not UTF-16 units", () => {
    expect(read(text({ maxLength: 2 }), "🙂🙂")).toEqual({ values: { t: "🙂🙂" } });
    expect(read(text({ maxLength: 2 }), "abc")).toEqual({ values: {}, error: "At most 2 characters" });
    expect(read(text({ maxLength: 1 }), "ab")).toEqual({ values: {}, error: "At most 1 character" });
    expect(read(text({ minLength: 3 }), "🙂🙂")).toEqual({ values: {}, error: "At least 3 characters" });
    expect(read(text({ minLength: 1, maxLength: 40 }), "x".repeat(41)).error).toBe("At most 40 characters");
    expect(read(text({ minLength: 3 }), "abc")).toEqual({ values: { t: "abc" } });
  });
  it("checks a pattern as JSON Schema does (a search, with the u flag) and ignores one that does not compile", () => {
    expect(read(text({ pattern: "^[a-z]+$" }), "abc")).toEqual({ values: { t: "abc" } });
    expect(read(text({ pattern: "^[a-z]+$" }), "abc1")).toEqual({
      values: {},
      error: "This does not match the expected format",
    });
    expect(read(text({ pattern: "b" }), "abc")).toEqual({ values: { t: "abc" } }); // unanchored
    expect(read(text({ pattern: "^\\p{Lu}" }), "Éa")).toEqual({ values: { t: "Éa" } }); // needs the u flag
    expect(read(text({ pattern: "^.$" }), "🙂")).toEqual({ values: { t: "🙂" } }); // one code point
    expect(read(text({ pattern: "(" }), "anything")).toEqual({ values: { t: "anything" } });
    expect(read(text({ pattern: "[a-" }), "anything")).toEqual({ values: { t: "anything" } });
  });
  it("email", () => {
    const field = text({ format: "email" });
    expect(read(field, "ada@example.com")).toEqual({ values: { t: "ada@example.com" } });
    expect(read(field, " ada@example.com ")).toEqual({ values: { t: "ada@example.com" } }); // as a browser's control does
    for (const bad of ["ada", "ada@", "@example.com", "a b@example.com", "ada@exa mple.com"])
      expect(read(field, bad)).toEqual({ values: {}, error: "Enter an email address" });
  });
  it("uri must parse as an absolute URL", () => {
    const field = text({ format: "uri" });
    expect(read(field, "https://example.com/a?b=1")).toEqual({ values: { t: "https://example.com/a?b=1" } });
    expect(read(field, "mailto:ada@example.com")).toEqual({ values: { t: "mailto:ada@example.com" } });
    for (const bad of ["example.com", "/path", "https://exa mple.com", "https://example.com/a b", "not a url"])
      expect(read(field, bad)).toEqual({ values: {}, error: "Enter a full address, such as https://example.com" });
  });
  it("date is YYYY-MM-DD and a real calendar date", () => {
    const field = text({ format: "date" });
    expect(read(field, "2024-02-29")).toEqual({ values: { t: "2024-02-29" } });
    expect(read(field, "0099-12-31")).toEqual({ values: { t: "0099-12-31" } });
    expect(read(field, "2023-02-29")).toEqual({ values: {}, error: "That date does not exist" });
    expect(read(field, "2024-13-01")).toEqual({ values: {}, error: "That date does not exist" });
    expect(read(field, "2024-00-10")).toEqual({ values: {}, error: "That date does not exist" });
    for (const bad of ["29/02/2024", "2024-2-9", "2024-02-29T10:00", "tomorrow"])
      expect(read(field, bad)).toEqual({ values: {}, error: "Enter a date as YYYY-MM-DD" });
  });
  it("date-time turns the control's local wall time into an ISO instant", () => {
    const field = text({ format: "date-time" });
    // New York: UTC-5 in January, UTC-4 in July
    expect(read(field, "2026-01-02T03:04")).toEqual({ values: { t: "2026-01-02T08:04:00.000Z" } });
    expect(read(field, "2026-01-02T03:04:05")).toEqual({ values: { t: "2026-01-02T08:04:05.000Z" } });
    expect(read(field, "2026-07-02T03:04:05.25")).toEqual({ values: { t: "2026-07-02T07:04:05.250Z" } });
    expect(read(field, "2026-01-02T03:04").values.t).toBe(new Date(2026, 0, 2, 3, 4).toISOString());
    expect(read(field, "0050-06-01T00:00").values.t).toMatch(/^0050-06-01T0\d:\d\d:\d\d\.000Z$/); // not the year 1950
  });
  it("date-time accepts an instant that is already ISO and keeps it as written", () => {
    const field = text({ format: "date-time" });
    for (const iso of ["2026-01-02T03:04:05Z", "2026-01-02T03:04:05.123Z", "2026-01-02T03:04:05+05:30"])
      expect(read(field, iso)).toEqual({ values: { t: iso } });
  });
  it("date-time rejects what is not a real moment", () => {
    const field = text({ format: "date-time" });
    for (const bad of [
      "2026-01-02",
      "03:04",
      "2026-02-30T10:00",
      "2026-01-02T24:00",
      "2026-01-02T10:60",
      "2026-13-02T10:00:00Z",
      "2026-01-02T10:00:00+25:00",
      "2026-01-02 10:00",
      "next week",
    ])
      expect(read(field, bad)).toEqual({ values: {}, error: "Enter a date and a time" });
  });
  it("a value that is not text is an empty control", () => {
    expect(read(text({ required: true }), ["a"])).toEqual({ values: {}, error: "Enter an answer" });
    expect(read(text(), true)).toEqual({ values: {} });
    expect(readSchemaValue(text(), undefined as unknown as SchemaRaw)).toEqual({ values: {} });
  });
});

describe("readSchemaValue: number", () => {
  it("parses decimals, signs and exponents; an empty optional number is omitted", () => {
    expect(read(number(), "")).toEqual({ values: {} });
    expect(read(number(), "  ")).toEqual({ values: {} });
    expect(read(number(), "12")).toEqual({ values: { n: 12 } });
    expect(read(number(), " -0.5 ")).toEqual({ values: { n: -0.5 } });
    expect(read(number(), "+3")).toEqual({ values: { n: 3 } });
    expect(read(number(), ".5")).toEqual({ values: { n: 0.5 } });
    expect(read(number(), "1e3")).toEqual({ values: { n: 1000 } });
    expect(Object.is(read(number(), "-0").values.n, 0)).toBe(true);
  });
  it("rejects what is not a finite number", () => {
    for (const bad of [
      "abc",
      "1e999",
      "-1e999",
      "NaN",
      "Infinity",
      "-Infinity",
      "0x10",
      "1,5",
      "1 2",
      "12px",
      "--1",
      ".",
    ])
      expect(read(number(), bad)).toEqual({ values: {}, error: "Enter a number" });
    expect(read(number({ required: true }), "")).toEqual({ values: {}, error: "Enter a number" });
  });
  it("integer", () => {
    const field = number({ integer: true });
    expect(read(field, "7")).toEqual({ values: { n: 7 } });
    expect(read(field, "7.0")).toEqual({ values: { n: 7 } });
    expect(read(field, "1.5")).toEqual({ values: {}, error: "Enter a whole number" });
    expect(read(field, "abc")).toEqual({ values: {}, error: "Enter a whole number" });
    expect(read(number({ integer: true, required: true }), "")).toEqual({ values: {}, error: "Enter a whole number" });
    expect(read(field, "9007199254740993")).toEqual({ values: {}, error: "That number is too large" });
  });
  it("minimum and maximum are inclusive", () => {
    const field = number({ min: 0, max: 5 });
    expect(read(field, "0")).toEqual({ values: { n: 0 } });
    expect(read(field, "5")).toEqual({ values: { n: 5 } });
    expect(read(field, "-0.01")).toEqual({ values: {}, error: "Enter 0 or more" });
    expect(read(field, "5.01")).toEqual({ values: {}, error: "Enter 5 or less" });
  });
});

describe("readSchemaValue: boolean", () => {
  it("is always answered, true or false, whatever the control holds", () => {
    const field: SchemaField = { type: "boolean", key: "b", label: "B", required: false };
    expect(read(field, true)).toEqual({ values: { b: true } });
    expect(read(field, false)).toEqual({ values: { b: false } });
    expect(read(field, "")).toEqual({ values: { b: false } });
    expect(read(field, "true")).toEqual({ values: { b: true } });
    expect(read(field, "false")).toEqual({ values: { b: false } });
    expect(read(field, ["true"])).toEqual({ values: { b: false } });
    expect(read({ ...field, required: true }, false)).toEqual({ values: { b: false } });
  });
});

describe("readSchemaValue: select", () => {
  it("an option, no answer, and a value that was never offered", () => {
    expect(read(select(), "b")).toEqual({ values: { s: "b" } });
    expect(read(select(), "")).toEqual({ values: {} });
    expect(read(select({ required: true }), "")).toEqual({ values: {}, error: "Choose one" });
    expect(read(select(), "z")).toEqual({ values: {}, error: "Choose one of the listed options" });
    expect(read(select(), "A")).toEqual({ values: {}, error: "Choose one of the listed options" }); // the label is not the value
  });
  it("Other chosen with text sends ONLY the companion key", () => {
    const field = select({ key: "x", other: OTHER });
    expect(read(field, "", { otherChosen: true, other: "my own" })).toEqual({ values: { x_custom: "my own" } });
    // a stale radio value next to a chosen Other is not sent
    expect(read(field, "a", { otherChosen: true, other: " spaced " })).toEqual({ values: { x_custom: " spaced " } });
    expect(read({ ...field, required: true }, "", { otherChosen: true, other: "mine" })).toEqual({
      values: { x_custom: "mine" },
    });
  });
  it("Other chosen with blank text is an error on the field; Other text without Other chosen is ignored", () => {
    const field = select({ key: "x", other: OTHER });
    const error = "Type your own answer, or choose something else";
    expect(read(field, "", { otherChosen: true, other: "  " })).toEqual({ values: {}, error });
    expect(read(field, "a", { otherChosen: true })).toEqual({ values: {}, error });
    expect(read(field, "a", { other: "left over" })).toEqual({ values: { x: "a" } });
    expect(read(field, "", { other: "left over", otherChosen: false })).toEqual({ values: {} });
  });
  it("otherChosen on a field without Other means nothing", () => {
    expect(read(select(), "a", { otherChosen: true, other: "x" })).toEqual({ values: { s: "a" } });
  });
});

describe("readSchemaValue: multiselect", () => {
  it("keeps known values in the order of the options", () => {
    expect(read(multi(), ["c", "a"])).toEqual({ values: { m: ["a", "c"] } });
    expect(read(multi(), ["c", "nope", "c"])).toEqual({ values: { m: ["c"] } });
    expect(read(multi(), "b")).toEqual({ values: { m: ["b"] } });
  });
  it("nothing chosen: omitted when optional, an empty list and an error when required", () => {
    expect(read(multi(), [])).toEqual({ values: {} });
    expect(read(multi({ minItems: 2 }), [])).toEqual({ values: {} });
    expect(read(multi(), ["nope"])).toEqual({ values: {} });
    expect(read(multi({ required: true }), [])).toEqual({ values: { m: [] }, error: "Choose at least one" });
    expect(read(multi({ required: true, minItems: 2 }), [])).toEqual({ values: { m: [] }, error: "Choose at least 2" });
    expect(read(multi({ required: true, minItems: 0 }), [])).toEqual({
      values: { m: [] },
      error: "Choose at least one",
    });
  });
  it("minItems and maxItems", () => {
    expect(read(multi({ minItems: 2 }), ["a"])).toEqual({ values: {}, error: "Choose at least 2" });
    expect(read(multi({ minItems: 2 }), ["a", "b"])).toEqual({ values: { m: ["a", "b"] } });
    expect(read(multi({ maxItems: 2 }), ["a", "b", "c"])).toEqual({ values: {}, error: "Choose at most 2" });
    expect(read(multi({ maxItems: 1 }), ["a", "b"])).toEqual({ values: {}, error: "Choose at most one" });
    expect(read(multi({ maxItems: 2 }), ["a", "b"])).toEqual({ values: { m: ["a", "b"] } });
  });
  it("Other sends the key with the other choices (possibly none) AND the companion key", () => {
    const field = multi({ key: "x", other: OTHER });
    expect(read(field, ["b"], { otherChosen: true, other: "mine" })).toEqual({
      values: { x: ["b"], x_custom: "mine" },
    });
    expect(read(field, [], { otherChosen: true, other: "mine" })).toEqual({ values: { x: [], x_custom: "mine" } });
    expect(read({ ...field, required: true }, [], { otherChosen: true, other: "mine" })).toEqual({
      values: { x: [], x_custom: "mine" },
    });
    expect(read(field, ["b"], { other: "not chosen" })).toEqual({ values: { x: ["b"] } });
  });
  it("a chosen Other counts towards minItems and maxItems, and needs text", () => {
    const field = multi({ key: "x", other: OTHER, minItems: 2, maxItems: 2 });
    expect(read(field, ["a"], { otherChosen: true, other: "mine" })).toEqual({
      values: { x: ["a"], x_custom: "mine" },
    });
    expect(read(field, ["a", "b"], { otherChosen: true, other: "mine" })).toEqual({
      values: {},
      error: "Choose at most 2",
    });
    expect(read(field, [], { otherChosen: true, other: "mine" })).toEqual({ values: {}, error: "Choose at least 2" });
    expect(read(field, ["a", "b"], { otherChosen: true, other: " " })).toEqual({
      values: {},
      error: "Type your own answer, or choose something else",
    });
  });
});

describe("readSchemaValue: unsupported", () => {
  it("blocks the form only when it is required", () => {
    const field: SchemaField = { type: "unsupported", key: "u", label: "U", required: false, reason: "x" };
    expect(read(field, "anything")).toEqual({ values: {} });
    expect(read({ ...field, required: true }, "anything")).toEqual({
      values: {},
      error: "This question cannot be answered here",
    });
  });
});

describe("readSchemaValues", () => {
  const fields = schemaFields(RELEASE);

  it("builds the answer of notes 02 §5.2: defaults a control holds are sent, empty optional fields are left out", () => {
    const result = readSchemaValues(fields, {
      channel: { value: "beta" },
      branch: { value: "main" },
      notes: { value: "" },
      contact: { value: "" },
      retries: { value: "2" },
      ratio: { value: "" },
      dryRun: { value: false },
      targets: { value: ["npm", "docker"] },
      labels: { value: [] },
    });
    expect(result).toEqual({
      values: { channel: "beta", branch: "main", retries: 2, dryRun: false, targets: ["npm", "docker"] },
      valid: true,
      errors: {},
    });
    expect(Object.keys(result.values)).toEqual(["channel", "branch", "retries", "dryRun", "targets"]);
  });

  it("collects one error per field, keyed by the field's key, and still returns what could be read", () => {
    const result = readSchemaValues(fields, {
      channel: { value: "" },
      contact: { value: "nope" },
      retries: { value: "9" },
      ratio: { value: "0.5" },
      dryRun: { value: true },
      targets: { value: [] },
    });
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual({
      channel: "Choose one",
      contact: "Enter an email address",
      retries: "Enter 5 or less",
      targets: "Choose at least one",
    });
    expect(result.values).toEqual({ ratio: 0.5, dryRun: true, targets: [] });
  });

  it("reads a field with no entry as an empty control", () => {
    expect(readSchemaValues(fields, {})).toEqual({
      values: { dryRun: false, targets: [] },
      valid: false,
      errors: { channel: "Choose one", targets: "Choose at least one" },
    });
    expect(readSchemaValues([], {})).toEqual({ values: {}, valid: true, errors: {} });
    // an entry the object merely inherits is not what a control holds
    const inherited: Record<string, SchemaRaw> = Object.create({ notes: { value: "from the prototype" } });
    expect(readSchemaValues(fields, inherited).values).toEqual({ dryRun: false, targets: [] });
  });

  it("keys that are special in JavaScript are ordinary keys", () => {
    const odd = schemaFields(
      JSON.parse(
        '{"properties":{"__proto__":{"type":"string"},"constructor":{"type":"string"},"toString":{"type":"integer"}},"required":["constructor"]}',
      ),
    );
    const raw: Record<string, SchemaRaw> = JSON.parse('{"__proto__":{"value":"p"},"toString":{"value":"x"}}');
    const result = readSchemaValues(odd, raw);
    expect(Object.keys(result.values)).toEqual(["__proto__"]);
    expect(Object.getOwnPropertyDescriptor(result.values, "__proto__")?.value).toBe("p");
    expect(Object.getPrototypeOf(result.values)).toBe(Object.prototype);
    // `constructor` has no entry in raw: the inherited Object is not mistaken for one
    expect(Object.entries(result.errors)).toEqual([
      ["constructor", "Enter an answer"],
      ["toString", "Enter a whole number"],
    ]);
    expect(JSON.stringify(result.values)).toBe('{"__proto__":"p"}');
    // and an error is kept under such a key too
    const empty = readSchemaValues(
      schemaFields(JSON.parse('{"properties":{"__proto__":{"type":"string"}},"required":["__proto__"]}')),
      {},
    );
    expect(empty.valid).toBe(false);
    expect(Object.getOwnPropertyDescriptor(empty.errors, "__proto__")?.value).toBe("Enter an answer");
    expect(Object.getPrototypeOf(empty.errors)).toBe(Object.prototype);
  });

  it("the four answers Claude's adapter understands for a question with a free-text companion", () => {
    const single = select({ key: "question_0", other: { key: "question_0_custom", label: "Other" } });
    const many = multi({ key: "question_1", other: { key: "question_1_custom", label: "Other" } });
    const answer = (raw: Record<string, SchemaRaw>) => readSchemaValues([single, many], raw);
    expect(answer({ question_0: { value: "a" }, question_1: { value: [] } }).values).toEqual({ question_0: "a" });
    expect(
      answer({ question_0: { value: "", otherChosen: true, other: "my own" }, question_1: { value: [] } }).values,
    ).toEqual({ question_0_custom: "my own" });
    expect(
      answer({ question_0: { value: "" }, question_1: { value: ["a", "c"], otherChosen: true, other: "and this" } })
        .values,
    ).toEqual({ question_1: ["a", "c"], question_1_custom: "and this" });
    expect(answer({ question_0: { value: "" }, question_1: { value: [] } })).toEqual({
      values: {},
      valid: true,
      errors: {},
    });
  });
});

/* ── property-style: whatever a control holds, an accepted answer fits the schema ── */

type Json = Record<string, unknown>;

/** A checker for the subset: why `value` does not fit the property schema, or null. */
function misfit(prop: Json, value: unknown): string | null {
  if (prop.type === "boolean") return typeof value === "boolean" ? null : "not a boolean";
  if (prop.type === "number" || prop.type === "integer") {
    if (typeof value !== "number" || !Number.isFinite(value)) return "not a finite number";
    if (prop.type === "integer" && !Number.isInteger(value)) return "not an integer";
    if (typeof prop.minimum === "number" && value < prop.minimum) return "below minimum";
    if (typeof prop.maximum === "number" && value > prop.maximum) return "above maximum";
    return null;
  }
  const choices = (list: unknown, titled: unknown): string[] | null =>
    Array.isArray(titled) ? titled.map((o: { const: string }) => o.const) : Array.isArray(list) ? list : null;
  if (prop.type === "array") {
    const items = prop.items as Json;
    const allowed = choices(items.enum, items.anyOf) ?? [];
    if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) return "not a list of strings";
    if (value.some((v) => !allowed.includes(v))) return "an unknown choice";
    if (new Set(value).size !== value.length) return "a repeated choice";
    return null;
  }
  if (typeof value !== "string") return "not a string";
  const allowed = choices(prop.enum, prop.oneOf);
  if (allowed) return allowed.includes(value) ? null : "not an offered choice";
  const length = [...value].length;
  if (typeof prop.minLength === "number" && length < prop.minLength) return "too short";
  if (typeof prop.maxLength === "number" && length > prop.maxLength) return "too long";
  if (typeof prop.pattern === "string" && prop.pattern !== "(" && !new RegExp(prop.pattern, "u").test(value))
    return "pattern"; // "(" is the fixture's pattern that does not compile: no validator can apply it
  if (prop.format === "email" && !/^[^@\s]+@[^@\s]+$/.test(value)) return "email";
  if (prop.format === "uri" && !URL.canParse(value)) return "uri";
  if (prop.format === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "date";
  if (prop.format === "date-time" && (Number.isNaN(Date.parse(value)) || !/T.*(Z|[+-]\d\d:\d\d)$/.test(value)))
    return "date-time";
  return null;
}

/** Why the whole answer does not fit the schema, or null. `others` are the companion keys folded into choice fields. */
function invalid(schema: Json, values: Record<string, SchemaValue>, others: Record<string, string>): string | null {
  const properties = schema.properties as Record<string, Json>;
  for (const key of Object.keys(values)) {
    if (!Object.hasOwn(properties, key)) return `${key}: not in the schema`;
    const why = misfit(properties[key], values[key]);
    if (why) return `${key}: ${why}`;
  }
  for (const [key, prop] of Object.entries(properties)) {
    if (prop.type !== "array" || !Object.hasOwn(values, key)) continue;
    const total = (values[key] as string[]).length + (Object.hasOwn(values, others[key] ?? "") ? 1 : 0);
    if (typeof prop.minItems === "number" && total < prop.minItems) return `${key}: too few`;
    if (typeof prop.maxItems === "number" && total > prop.maxItems) return `${key}: too many`;
  }
  for (const key of (schema.required as string[] | undefined) ?? [])
    if (!Object.hasOwn(values, key)) return `${key}: required and missing`;
  return null;
}

/** The fold the ACP edge applies (a plain `<key>_custom` string directly after a choice field), for these tests. */
function fold(fields: SchemaField[]): { fields: SchemaField[]; others: Record<string, string> } {
  const out: SchemaField[] = [];
  const others: Record<string, string> = {};
  for (const field of fields) {
    const before = out[out.length - 1];
    if (
      field.type === "text" &&
      before &&
      (before.type === "select" || before.type === "multiselect") &&
      field.key === `${before.key}_custom`
    ) {
      out[out.length - 1] = { ...before, other: { key: field.key, label: field.label } };
      others[before.key] = field.key;
    } else out.push(field);
  }
  return { fields: out, others };
}

function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEXTS = [
  "",
  " ",
  "a",
  "abc",
  "ABC",
  "hello world",
  "🙂🙂🙂",
  "x".repeat(50),
  "ada@example.com",
  "ada@",
  "https://example.com/x",
  "example.com",
  "2024-02-29",
  "2023-02-29",
  "2026-01-02T03:04",
  "2026-01-02T03:04:05Z",
  "2026-02-31T03:04",
  "0",
  "-0",
  "3",
  "3.5",
  "-7",
  "1e3",
  "1e999",
  "NaN",
  "Infinity",
  "abc1",
  "12px",
  "9007199254740993",
  "stable",
  "beta",
  "npm",
  "<script>",
  "__proto__",
];
const LIKELY: Record<string, string[]> = {
  plain: ["abc", "hello", "ab", "", "ABC", "x y", "abcde"],
  email: ["ada@example.com", "", "a.b@c.org", "ada@"],
  uri: ["https://example.com/x", "", "mailto:a@b.c", "example.com"],
  date: ["2024-02-29", "1999-12-31", "", "2023-02-29"],
  "date-time": ["2026-01-02T03:04", "2026-07-02T03:04:05", "2026-01-02T03:04:05Z", "", "2026-02-31T03:04"],
  number: ["0", "1", "0.5", "3", "-5", "1000", "", "7.25", "1e2"],
};
const CHOICES = [
  "a",
  "b",
  "c",
  "stable",
  "beta",
  "npm",
  "docker",
  "bug",
  "feature",
  "main",
  "",
  "zzz",
  "date-fns",
  "web",
];

const SCHEMAS: Record<string, Json> = {
  release: RELEASE,
  strings: {
    properties: {
      plain: { type: "string" },
      short: { type: "string", minLength: 2, maxLength: 5 },
      lower: { type: "string", pattern: "^[a-z]+$" },
      broken: { type: "string", pattern: "(" },
      email: { type: "string", format: "email" },
      uri: { type: "string", format: "uri" },
      date: { type: "string", format: "date" },
      when: { type: "string", format: "date-time" },
    },
    required: ["short", "date"],
  },
  numbers: {
    properties: {
      any: { type: "number" },
      ratio: { type: "number", minimum: 0, maximum: 1 },
      count: { type: "integer", minimum: -5, maximum: 1000 },
      whole: { type: "integer" },
      on: { type: "boolean" },
    },
    required: ["count", "on"],
  },
  lists: {
    properties: {
      optional: { type: "array", items: { enum: ["a", "b", "c"] } },
      needed: { type: "array", items: { type: "string", enum: ["a", "b", "c"] } },
      two: {
        type: "array",
        minItems: 2,
        maxItems: 2,
        items: {
          anyOf: [
            { const: "a", title: "A" },
            { const: "b", title: "B" },
            { const: "c", title: "C" },
          ],
        },
      },
      neededTwo: { type: "array", minItems: 2, items: { enum: ["a", "b", "c"] } },
    },
    required: ["needed", "neededTwo"],
  },
  claude: {
    type: "object",
    properties: {
      question_0: {
        type: "string",
        oneOf: [
          { const: "date-fns", title: "date-fns" },
          { const: "a", title: "A" },
        ],
      },
      question_0_custom: { type: "string", title: "Other" },
      question_1: {
        type: "array",
        minItems: 1,
        maxItems: 2,
        items: {
          anyOf: [
            { const: "web", title: "web" },
            { const: "a", title: "a" },
            { const: "b", title: "b" },
          ],
        },
      },
      question_1_custom: { type: "string", title: "Other" },
    },
  },
  mixed: {
    properties: {
      odd: { type: "object" },
      neededOdd: { type: "_future" },
      name: { type: "string" },
    },
    required: ["neededOdd"],
  },
};

describe("property: an accepted answer always fits the schema", () => {
  for (const [name, schema] of Object.entries(SCHEMAS)) {
    it(`${name}: 400 random fillings`, () => {
      const { fields, others } = fold(schemaFields(schema));
      const allowedKeys = new Set(Object.keys(schema.properties as Json));
      const random = prng(name.length * 7919);
      const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)];
      let accepted = 0;
      for (let run = 0; run < 400; run++) {
        const raw: Record<string, SchemaRaw> = {};
        for (const field of fields) {
          if (random() < 0.08) continue; // no entry at all
          // mostly something plausible for the field, sometimes anything at all
          let value: SchemaRaw["value"] = pick(TEXTS);
          if (field.type === "text" && random() < 0.8) value = pick(LIKELY[field.format ?? "plain"]);
          if (field.type === "number" && random() < 0.8) value = pick(LIKELY.number);
          if (field.type === "boolean") value = random() < 0.5;
          if (field.type === "select") value = random() < 0.7 ? pick(field.options).value : pick(CHOICES);
          if (field.type === "multiselect") {
            const pool = [...field.options.map((o) => o.value), ...field.options.map((o) => o.value), pick(CHOICES)];
            value = pool.filter(() => random() < 0.35);
          }
          raw[field.key] = { value, otherChosen: random() < 0.3, other: random() < 0.6 ? pick(TEXTS) : undefined };
        }
        const result = readSchemaValues(fields, raw);
        const context = `${name} #${run} ${JSON.stringify(raw)} → ${JSON.stringify(result)}`;
        expect(result.valid, context).toBe(Object.keys(result.errors).length === 0);
        for (const [key, value] of Object.entries(result.values)) {
          expect(allowedKeys.has(key), context).toBe(true);
          expect(value, context).not.toBeUndefined();
          expect(typeof value === "number" && !Number.isFinite(value), context).toBe(false);
          // even in a rejected form, what is returned has the right type for its key
          expect(
            misfit(
              {
                ...(schema.properties as Record<string, Json>)[key],
                minLength: undefined,
                maxLength: undefined,
                pattern: undefined,
                minimum: undefined,
                maximum: undefined,
              },
              value,
            ),
            context,
          ).toBeNull();
        }
        for (const key of Object.keys(result.errors))
          expect(
            fields.some((f) => f.key === key),
            context,
          ).toBe(true);
        expect(JSON.parse(JSON.stringify(result.values)), context).toEqual(result.values); // plain JSON, nothing lost
        if (!result.valid) continue;
        accepted++;
        expect(invalid(schema, result.values, others), context).toBeNull();
      }
      // the generator must reach both verdicts, or the property proves nothing
      if (name === "mixed") expect(accepted).toBe(0);
      else expect(accepted).toBeGreaterThan(10);
    });
  }

  it("a form with a required field it cannot draw is never accepted", () => {
    const fields = schemaFields(SCHEMAS.mixed);
    expect(readSchemaValues(fields, { name: { value: "Ada" } })).toEqual({
      values: { name: "Ada" },
      valid: false,
      errors: { neededOdd: "This question cannot be answered here" },
    });
  });
});
