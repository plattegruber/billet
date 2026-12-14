// Setup 3 · Studio. The conversation on the left, a canvas on the right that shows what the conversation is about:
// the plan as a graph, the changes as they are written, the running result, and the checks. The canvas follows the
// foreman as it works, and the reader can look at any of it at any time.
import { useState } from "react";
import { type ChatState, type Status, type TaskNode } from "@/core";
import {
  Badge,
  Diff,
  EmptyState,
  Panel,
  ScrollFollow,
  Segmented,
  StatusLamp,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  TaskGraph,
} from "@/react";
import { BACKLOG, guessRepo } from "../factory/content";
import { EDITS } from "./canned";
import type { Beat, Script } from "./engine";
import { SetupBar, SetupNote, foremanStatus, useTheme, type SetupMeta } from "./frame";
import { Composer, PlanList, Transcript } from "./transcript";
import { useForeman } from "./use-foreman";

export const meta: SetupMeta = {
  id: "studio",
  code: "S-03",
  title: "Studio",
  who: "A product engineer who thinks in pictures.",
  why: "Talks to the foreman beside a canvas: the plan as a graph, each change as it is written, the running result, and the checks. If the preview looks wrong, they say so in the chat before anything is merged.",
  facts: [
    { label: "Device", value: "A wide monitor, chat on the left" },
    { label: "Pings", value: "Only while a session is open" },
    { label: "Crew", value: "Foreman plus one builder, big tier" },
    { label: "Merges", value: "Pull requests, reviewed in the canvas" },
    { label: "Budget", value: "$15 a day" },
  ],
  tags: ["canvas", "live preview", "one change at a time"],
};

const SCALE = [
  "Read the recipe model",
  "Write scale() with kitchen rounding",
  "Add a servings picker",
  "Test the rounding",
  "Look at it in the browser",
] as const;
// What waits for what, by plan entry.
const AFTER: Record<string, string[]> = {
  [SCALE[1]]: [SCALE[0]],
  [SCALE[2]]: [SCALE[0]],
  [SCALE[3]]: [SCALE[1]],
  [SCALE[4]]: [SCALE[2], SCALE[3]],
};

const plan = (doneUpTo: number, running = true) =>
  SCALE.map((title, i) => ({
    title,
    status: (i < doneUpTo ? "done" : i === doneUpTo && running ? "running" : "queued") as Status,
  }));

const scaleChange = BACKLOG.find((t) => t.title.startsWith("Scale ingredient"))!.change!;

const servings: Beat[] = [
  {
    think:
      "Amounts are stored for the recipe's base servings, so scaling is one multiply. The work is rounding to what a cook can measure, and not showing 1.333 eggs.",
  },
  { plan: plan(0) },
  { effect: "tab", arg: "plan" },
  { tool: { id: "r1", title: "Read src/models/recipe.ts", kind: "read", ms: 500 } },
  { tool: { id: "r2", title: "Read src/scale.ts", kind: "read", ms: 400 } },
  { plan: plan(1) },
  {
    say: "Plan's on the right. Starting with `scale()`: grams round to 5, spoons to quarters, eggs and lemons up to whole ones.",
  },
  { effect: "tab", arg: "changes" },
  {
    tool: {
      id: "e1",
      title: "Edit src/scale.ts",
      kind: "edit",
      ms: 1200,
      diff: { path: scaleChange.path, old: scaleChange.old, next: scaleChange.next },
    },
  },
  { plan: plan(2) },
  {
    tool: {
      id: "e2",
      title: "Create src/components/Servings.tsx",
      kind: "edit",
      ms: 1100,
      diff: {
        path: "src/components/Servings.tsx",
        old: null,
        next: `export function Servings({ value, onChange }: Props) {
  return (
    <fieldset className="servings">
      <legend>Servings</legend>
      {[2, 4, 8].map((n) => (
        <label key={n}>
          <input type="radio" checked={value === n} onChange={() => onChange(n)} />
          {n}
        </label>
      ))}
    </fieldset>
  );
}`,
      },
    },
  },
  { plan: plan(3) },
  {
    tool: {
      id: "e3",
      title: "Edit src/scale.test.ts",
      kind: "edit",
      ms: 700,
      diff: {
        path: "src/scale.test.ts",
        old: null,
        next: `test("eggs round up to whole ones", () => {
  expect(amount(egg(3), 2, 4)).toEqual({ qty: 2, unit: "whole" });
});
test("grams round to 5", () => {
  expect(amount(flour(200), 3, 4)).toEqual({ qty: 150, unit: "g" });
});`,
      },
    },
  },
  { effect: "tab", arg: "checks" },
  {
    tool: {
      id: "t",
      title: "npm test",
      kind: "execute",
      ms: 1500,
      output: "✓ src/scale.test.ts (8)\n✓ src/search.test.ts (31)\n… 96 passed · 0 failed · 14.2s",
    },
  },
  { plan: plan(4) },
  { effect: "tab", arg: "preview" },
  { tool: { id: "p", title: "Open /recipes/lemon-tart at 390 px", kind: "fetch", ms: 900, output: "preview ready" } },
  { plan: plan(5, false) },
  {
    say: "Done. The preview on the right is live: switch between 2, 4 and 8 servings. Halving the tart gives 1½ eggs, so it says **2 eggs**, not 1.5.",
  },
  {
    ask: {
      title: "Open a pull request for this?",
      detail: "recipe-box · 3 files · 96 tests pass",
      options: [
        { id: "pr", label: "Open pull request", intent: "allow" },
        { id: "wait", label: "Not yet", intent: "neutral" },
      ],
    },
    then: {
      pr: [
        {
          tool: {
            id: "pr",
            title: "gh pr create",
            kind: "execute",
            ms: 800,
            output: "PR 433 · shed/433-servings-picker",
          },
        },
        { say: "Opened PR 433. It's in your queue with the preview attached." },
      ],
      wait: [{ say: "Okay. Tell me what to change; the preview updates as I go." }],
    },
  },
];

const script: Script = {
  history: [
    {
      beats: [
        {
          say: "This is the studio. Ask for a change and I'll lay it out on the right as I go: the plan, each edit, a preview you can use, and the checks.",
        },
      ],
    },
  ],
  replies: [{ match: /servings|scal|portion/i, beats: servings }],
  fallback: (text) => {
    const repo = guessRepo(text);
    const e = EDITS[repo];
    const steps = [`Find where this lives in ${repo}`, "Make the change", "Run the tests"];
    const p = (n: number) =>
      steps.map((title, i) => ({ title, status: (i < n ? "done" : i === n ? "running" : "queued") as Status }));
    return [
      { plan: p(0) },
      { effect: "tab", arg: "plan" },
      { tool: { id: "r", title: `Read ${e.path}`, kind: "read", ms: 500 } },
      { plan: p(1) },
      { effect: "tab", arg: "changes" },
      {
        tool: {
          id: "e",
          title: `Edit ${e.path}`,
          kind: "edit",
          ms: 1000,
          diff: { path: e.path, old: e.old, next: e.next },
        },
      },
      { plan: p(2) },
      { effect: "tab", arg: "checks" },
      { tool: { id: "t", title: "Run the tests", kind: "execute", ms: 1100, output: e.tests } },
      { plan: p(3) },
      { say: `Done in \`${repo}\`: one file, tests pass. No preview for this one; nothing on screen changes.` },
    ];
  },
};

// —— The preview: a recipe card that really scales ——

const BASE = 4;
const INGREDIENTS = [
  { name: "plain flour", qty: 200, unit: "g" },
  { name: "cold butter", qty: 100, unit: "g" },
  { name: "caster sugar", qty: 150, unit: "g" },
  { name: "eggs", qty: 3, unit: "whole" },
  { name: "lemons", qty: 2, unit: "whole" },
  { name: "salt", qty: 0.5, unit: "tsp" },
];
const FRACTIONS: Record<number, string> = { 0.25: "¼", 0.5: "½", 0.75: "¾" };
function kitchen(qty: number, unit: string) {
  if (unit === "g") return `${Math.round(qty / 5) * 5} g`;
  if (unit === "whole") return String(Math.ceil(qty));
  const q = Math.round(qty * 4) / 4;
  const whole = Math.floor(q);
  const frac = FRACTIONS[q - whole] ?? "";
  return `${whole || ""}${frac || (whole ? "" : "0")} ${unit}`;
}

function Preview() {
  const [n, setN] = useState("4");
  return (
    <div className="flex flex-col border border-line">
      <p className="num border-b border-line bg-sunk px-3 py-1.5 text-xs text-ink-3">
        localhost:4321/recipes/lemon-tart
      </p>
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">Lemon tart</p>
            <p className="text-sm text-ink-3">From Grandma's card box · 1 h 10 min</p>
          </div>
          <Badge tone="signal" variant="hatch">
            new
          </Badge>
        </div>
        <Segmented
          label="Servings"
          name="servings"
          size="sm"
          value={n}
          onChange={setN}
          options={["2", "4", "8"].map((v) => ({ value: v, label: `${v} servings` }))}
        />
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {INGREDIENTS.map((i) => (
            <li key={i.name} className="flex items-baseline justify-between py-1.5 text-sm">
              <span>{i.name}</span>
              <span className="num">{kitchen((i.qty * Number(n)) / BASE, i.unit)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function graph(state: ChatState): TaskNode[] {
  const p = state.plan ?? [];
  const known = p.every((e) => (SCALE as readonly string[]).includes(e.title));
  return p.map((e, i) => ({
    id: e.title,
    label: e.title,
    status: e.status,
    after: known ? AFTER[e.title] : i ? [p[i - 1].title] : undefined,
  }));
}

export function View() {
  const [dark, setDark] = useTheme();
  const [tab, setTab] = useState("plan");
  const { store, runner, state, busy, waiting } = useForeman(
    meta.id,
    script,
    (name, arg) => name === "tab" && setTab(String(arg)),
  );
  const lamp = foremanStatus(busy, waiting);
  const tools = state.items.filter((i) => i.kind === "tool");
  const diffs = tools.flatMap((t) => t.content.flatMap((c) => (c.type === "diff" ? [{ tool: t, c }] : []))).reverse();
  const checks = tools.filter((t) => t.toolKind === "execute");
  const previewed = tools.some((t) => t.toolKind === "fetch" && t.status === "done");

  return (
    <div className="flex h-dvh min-h-[640px] flex-col bg-paper text-ink">
      <header className="shrink-0 border-b border-ink px-4">
        <SetupBar meta={meta} status={lamp.status} statusLabel={lamp.label} dark={dark} setDark={setDark} />
      </header>
      <main className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section aria-label="Conversation" className="flex min-h-0 flex-col border-line lg:border-r">
          <ScrollFollow label="Conversation with the foreman" className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <Transcript state={state} store={store} />
          </ScrollFollow>
          <div className="border-t border-line p-3">
            <Composer
              busy={busy}
              onSend={(t) => void runner.send(t)}
              onStop={runner.stop}
              suggestions={["Let people scale recipes by servings", "Make recipe search ignore case"]}
            />
          </div>
        </section>
        <section aria-label="Canvas" className="flex min-h-0 flex-col overflow-y-auto bg-surface px-4 pt-2 pb-6">
          <Tabs selected={tab} onChange={setTab}>
            <TabList label="Canvas">
              <Tab id="plan">Plan</Tab>
              <Tab id="changes">Changes{diffs.length ? ` · ${diffs.length}` : ""}</Tab>
              <Tab id="preview">Preview</Tab>
              <Tab id="checks">Checks</Tab>
              <Tab id="about">Setup</Tab>
            </TabList>
            <TabPanel id="plan" className="flex flex-col gap-4 pt-4">
              {state.plan?.length ? (
                <>
                  <TaskGraph label="The foreman's plan, and what waits for what" nodes={graph(state)} />
                  <PlanList plan={state.plan} />
                </>
              ) : (
                <EmptyState
                  title="No plan yet"
                  detail="Ask for a change on the left; the plan appears here before any code is touched."
                />
              )}
            </TabPanel>
            <TabPanel id="changes" className="flex flex-col gap-4 pt-4">
              {diffs.length ? (
                diffs.map(({ tool, c }) =>
                  c.type === "diff" ? (
                    <div key={tool.id + c.path} className="flex flex-col gap-1.5">
                      <span className="flex items-center gap-2 text-sm">
                        <StatusLamp status={tool.status} showLabel={false} size="sm" /> {tool.title}
                      </span>
                      <Diff path={c.path} oldText={c.oldText} newText={c.newText} />
                    </div>
                  ) : null,
                )
              ) : (
                <EmptyState title="No changes yet" detail="Each edit shows up here as it is written." />
              )}
            </TabPanel>
            <TabPanel id="preview" className="pt-4">
              {previewed ? (
                <Preview />
              ) : (
                <EmptyState
                  title="Nothing to preview yet"
                  detail="When a change shows on screen, the foreman opens it here."
                />
              )}
            </TabPanel>
            <TabPanel id="checks" className="flex flex-col gap-3 pt-4">
              {checks.length ? (
                checks.map((t) => {
                  const out = t.content.flatMap((c) => (c.type === "parts" ? c.parts : []))[0];
                  return (
                    <Panel key={t.id} level={2} title={t.title} actions={<StatusLamp status={t.status} size="sm" />}>
                      <pre className="num text-xs leading-5 whitespace-pre-wrap text-ink-2">
                        {out?.type === "text" ? out.text : "running…"}
                      </pre>
                    </Panel>
                  );
                })
              ) : (
                <EmptyState title="No checks run yet" detail="Tests and builds the foreman runs land here." />
              )}
            </TabPanel>
            <TabPanel id="about" className="pt-4">
              <SetupNote meta={meta} />
            </TabPanel>
          </Tabs>
        </section>
      </main>
    </div>
  );
}
