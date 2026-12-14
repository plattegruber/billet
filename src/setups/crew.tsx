// Setup 4 · Crew. The foreman splits a job across the crew and reports back in one thread; every agent's own work is
// one click away in the roster. Questions come from the foreman, about a named agent's work, and hold that agent.
import { useState } from "react";
import { type ChatItem, type ChatState, type ChatTool, type Status, type WorkOrder } from "@/core";
import { Button, IdentityPlate, ScrollFollow, StatusLamp, WorkOrderList } from "@/react";
import type { Beat, Script } from "./engine";
import { SetupBar, SetupNote, foremanStatus, useTheme, type SetupMeta } from "./frame";
import { Composer, PlanList, Transcript } from "./transcript";
import { useForeman } from "./use-foreman";

export const meta: SetupMeta = {
  id: "crew",
  code: "S-04",
  title: "Crew",
  who: "A staff engineer with a dozen side projects and no patience for babysitting.",
  why: "Hands the foreman whole jobs that touch several repos. The foreman splits them across the crew and reports in one thread; each agent's own work is a click away when something smells off.",
  facts: [
    { label: "Device", value: "Laptop, three panes" },
    { label: "Pings", value: "When an agent is stuck" },
    { label: "Crew", value: "Foreman, 2 builders, janitor, inspector, scribe" },
    { label: "Merges", value: "Batched: one approval per job" },
    { label: "Budget", value: "$25 a day, $8 per job" },
  ],
  tags: ["multi-agent", "sub-threads", "batch jobs"],
};

const CREW = [
  { name: "smith-a", role: "Builder" },
  { name: "smith-b", role: "Builder" },
  { name: "janitor", role: "Upkeep" },
  { name: "inspector", role: "Checks" },
  { name: "scribe", role: "Docs" },
];

type P = "done" | "running" | "queued" | "blocked" | "failed";
const PLAN = [
  "blog → Node 24 · smith-a",
  "recipe-box → Node 24 · smith-b",
  "dotfiles: nvm default · janitor",
  "Check all three · inspector",
];
const plan = (...s: P[]) => PLAN.map((title, i) => ({ title, status: s[i] ?? "queued" }));

const node24: Beat[] = [
  {
    think:
      "Which repos run on Node? blog (Astro), recipe-box (Vite), and dotfiles sets the default version. Three independent changes, then one check across all of them.",
  },
  { plan: plan("running", "running", "running") },
  {
    say: "Three repos use Node: **blog**, **recipe-box** and **dotfiles**. Splitting it three ways; inspector checks all of them at the end.",
  },
  { tool: { id: "a", title: "smith-a · blog to Node 24", kind: "agent", open: true } },
  { tool: { id: "b", title: "smith-b · recipe-box to Node 24", kind: "agent", open: true } },
  { tool: { id: "j", title: "janitor · dotfiles: nvm default to 24", kind: "agent", open: true } },
  {
    tool: {
      id: "a1",
      in: "a",
      title: "Edit .nvmrc",
      kind: "edit",
      ms: 500,
      diff: { path: ".nvmrc", old: "22", next: "24" },
    },
  },
  {
    tool: {
      id: "j1",
      in: "j",
      title: "Edit zsh/nvm.zsh",
      kind: "edit",
      ms: 500,
      diff: { path: "zsh/nvm.zsh", old: "nvm alias default 22", next: "nvm alias default 24" },
    },
  },
  {
    tool: {
      id: "b1",
      in: "b",
      title: "Edit package.json",
      kind: "edit",
      ms: 600,
      diff: { path: "package.json", old: `"engines": { "node": ">=22" }`, next: `"engines": { "node": ">=24" }` },
    },
  },
  { tool: { id: "a2", in: "a", title: "npm run build", kind: "execute", ms: 900, output: "built 46 pages in 3.2s" } },
  { say: "blog builds on 24 with no code changes.", in: "a" },
  { tool: { id: "a", status: "done" } },
  { plan: plan("done", "running", "running") },
  { tool: { id: "j2", in: "j", title: "shellcheck zsh/", kind: "execute", ms: 400, output: "clean" } },
  { tool: { id: "j", status: "done" } },
  { plan: plan("done", "running", "done") },
  {
    tool: {
      id: "b2",
      in: "b",
      title: "npm test",
      kind: "execute",
      ms: 1400,
      status: "failed",
      output:
        "✗ src/share.test.ts › signs share links\n  TypeError: crypto.createHmac is not a function\n95 passed · 1 failed",
    },
  },
  {
    say: "One test fails: the share-link signer reaches for a global `crypto` that Node 24 no longer gives the test environment.",
    in: "b",
  },
  { plan: plan("done", "blocked", "done") },
  {
    ask: {
      about: "b",
      title: "recipe-box fails one test on Node 24",
      detail:
        "The share-link signer uses an old crypto import. smith-b can fix it (about 10 minutes, ~$0.30), or recipe-box can stay on Node 22 for now.",
      options: [
        { id: "fix", label: "Let smith-b fix it", intent: "allow" },
        { id: "pin", label: "Keep it on 22", intent: "neutral" },
        { id: "drop", label: "Leave recipe-box out", intent: "reject" },
      ],
    },
    then: {
      fix: [
        { plan: plan("done", "running", "done") },
        {
          tool: {
            id: "b3",
            in: "b",
            title: "Edit src/share.ts",
            kind: "edit",
            ms: 900,
            diff: {
              path: "src/share.ts",
              old: `const sig = crypto.createHmac("sha256", key)`,
              next: `import { createHmac } from "node:crypto";\n\nconst sig = createHmac("sha256", key)`,
            },
          },
        },
        { tool: { id: "b4", in: "b", title: "npm test", kind: "execute", ms: 1200, output: "96 passed · 0 failed" } },
        { tool: { id: "b", status: "done" } },
        { plan: plan("done", "done", "done", "running") },
        { tool: { id: "i", title: "inspector · check all three", kind: "agent", open: true } },
        {
          tool: {
            id: "i1",
            in: "i",
            title: "CI on Node 24: blog, recipe-box, dotfiles",
            kind: "execute",
            ms: 1600,
            output: "blog        ✓ build  ✓ links\nrecipe-box  ✓ test   ✓ build\ndotfiles    ✓ lint",
          },
        },
        { tool: { id: "i", status: "done" } },
        { plan: plan("done", "done", "done", "done") },
        {
          say: "All three are on Node 24. One approval covers the job: **PRs 434, 435 and 436** are grouped in your queue. Spent $1.84 of the $8 job budget.",
        },
      ],
      pin: [
        {
          tool: {
            id: "b5",
            in: "b",
            title: "Revert package.json",
            kind: "edit",
            ms: 500,
            diff: { path: "package.json", old: `"engines": { "node": ">=24" }`, next: `"engines": { "node": ">=22" }` },
          },
        },
        { tool: { id: "b", status: "done" } },
        { plan: plan("done", "done", "done", "done") },
        {
          say: "recipe-box stays on 22; I filed WO-437 to come back to the crypto import. blog and dotfiles are on 24, PRs 434 and 436 are in your queue.",
        },
      ],
      drop: [
        { tool: { id: "b", status: "idle" } },
        {
          say: "Dropped recipe-box from this job; its branch is deleted. blog and dotfiles are on 24, PRs 434 and 436 are in your queue.",
        },
      ],
    },
  },
];

const script: Script = {
  history: [
    {
      user: "Write the changelog for ledger 0.8.3",
      beats: [
        { tool: { id: "s", title: "scribe · changelog for ledger 0.8.3", kind: "agent", open: true } },
        {
          tool: {
            id: "s1",
            in: "s",
            title: "git log v0.8.2..HEAD",
            kind: "execute",
            ms: 0,
            output: "4 commits · 2 fixes, 1 feature, 1 chore",
          },
        },
        {
          tool: {
            id: "s2",
            in: "s",
            title: "Edit CHANGELOG.md",
            kind: "edit",
            ms: 0,
            diff: {
              path: "CHANGELOG.md",
              old: "## 0.8.2",
              next: "## 0.8.3\n\n- Fix: split transactions no longer lose a cent\n- New: `--json` on every report\n\n## 0.8.2",
            },
          },
        },
        { tool: { id: "s", status: "done" } },
        { say: "scribe wrote it; it rides along with PR 419." },
      ],
    },
  ],
  replies: [
    { match: /node|upgrade|bump/i, beats: node24 },
    {
      match: /who|doing|status|everyone/i,
      beats: [
        {
          say: "Right now nobody is mid-job. smith-a and smith-b are free, janitor sweeps at 02:00, inspector is idle, and scribe finished the ledger changelog.",
        },
      ],
    },
  ],
  fallback: (text) => [
    {
      tool: {
        id: "a",
        title: `smith-a · ${text.length > 40 ? text.slice(0, 38) + "…" : text}`,
        kind: "agent",
        open: true,
      },
    },
    { tool: { id: "a1", in: "a", title: "Plan the change", kind: "think", ms: 900, output: "2 files, 1 test" } },
    { say: "Looking into it now; I'll write up what I find.", in: "a" },
    { tool: { id: "a", status: "done" } },
    {
      say: "smith-a has it planned and queued behind nothing; you'll get one PR. Open smith-a in the roster to see the plan.",
    },
  ],
};

const agentTools = (state: ChatState, name: string) =>
  state.items.filter((i): i is ChatTool => i.kind === "tool" && i.title.startsWith(`${name} ·`));

function member(state: ChatState, name: string): { status: Status; task: string } {
  const last = agentTools(state, name).at(-1);
  if (!last) return { status: "idle", task: "Free" };
  return { status: last.status, task: last.title.split(" · ")[1] ?? last.title };
}

function orders(state: ChatState): WorkOrder[] {
  const jobs = CREW.flatMap((c) =>
    agentTools(state, c.name).map((t, i) => ({
      id: `WO-${434 + CREW.indexOf(c) * 3 + i}`,
      title: t.title.split(" · ")[1] ?? t.title,
      status: t.status,
      stage: t.status === "done" ? "Done" : t.status === "blocked" ? "You" : t.status === "failed" ? "Test" : "Build",
      assignee: c.name,
    })),
  );
  return [
    ...jobs.reverse(),
    {
      id: "WO-412",
      title: "Page me when the UPS battery drops below 40%",
      status: "queued",
      stage: "Inbox",
      assignee: "—",
    },
  ];
}

export function View() {
  const [dark, setDark] = useTheme();
  const [who, setWho] = useState("foreman");
  const { store, runner, state, busy, waiting } = useForeman(meta.id, script);
  const lamp = foremanStatus(busy, waiting);
  const items: ChatItem[] | undefined = who === "foreman" ? undefined : agentTools(state, who);

  const roster = (
    <nav aria-label="Crew" className="flex flex-col">
      {[{ name: "foreman", role: "Talks to you" }, ...CREW].map((c) => {
        const m = c.name === "foreman" ? { status: lamp.status, task: lamp.label } : member(state, c.name);
        return (
          <button
            key={c.name}
            type="button"
            aria-current={who === c.name ? "true" : undefined}
            onClick={() => setWho(c.name)}
            className="flex items-start gap-3 border-b border-line px-3 py-3 text-left outline-none hover:bg-sunk focus-visible:focus-ring aria-[current]:bg-sunk"
          >
            <IdentityPlate name={c.name} active={m.status === "running"} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{c.name}</span>
                <StatusLamp status={m.status} showLabel={false} size="sm" />
              </span>
              <span className="label text-ink-3">{c.role}</span>
              <span className="truncate text-xs text-ink-2">{m.task}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-dvh min-h-[640px] flex-col bg-paper text-ink">
      <header className="shrink-0 border-b border-ink px-4">
        <SetupBar meta={meta} status={lamp.status} statusLabel={lamp.label} dark={dark} setDark={setDark} />
      </header>
      <main className="grid min-h-0 flex-1 md:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_340px]">
        <aside aria-label="Roster" className="relative hidden min-h-0 overflow-y-auto border-r border-line md:block">
          {roster}
        </aside>
        <section aria-label={who === "foreman" ? "Foreman thread" : `${who}'s work`} className="flex min-h-0 flex-col">
          <div className="flex items-center gap-2 overflow-x-auto border-b border-line px-3 py-2 md:hidden">
            {["foreman", ...CREW.map((c) => c.name)].map((n) => (
              <Button key={n} size="sm" variant={who === n ? "secondary" : "ghost"} onClick={() => setWho(n)}>
                {n}
              </Button>
            ))}
          </div>
          {who !== "foreman" && (
            <p className="flex items-center gap-3 border-b border-line bg-sunk px-4 py-2 text-sm text-ink-2">
              Reading {who}'s work. To change it, talk to the foreman.
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setWho("foreman")}>
                Back to the foreman
              </Button>
            </p>
          )}
          <ScrollFollow label="Thread" className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            {items && !items.length ? (
              <p className="text-sm text-ink-3">{who} hasn't been given anything today.</p>
            ) : (
              <Transcript state={state} store={store} items={items} />
            )}
          </ScrollFollow>
          <div className="border-t border-line p-3">
            <Composer
              busy={busy}
              onSend={(t) => {
                setWho("foreman");
                void runner.send(t);
              }}
              onStop={runner.stop}
              suggestions={["Move every Node repo to Node 24", "Who's doing what?"]}
            />
          </div>
        </section>
        <aside
          aria-label="The job"
          className="hidden min-h-0 flex-col gap-5 overflow-y-auto border-l border-line p-4 xl:flex"
        >
          <div className="flex flex-col gap-2">
            <h2 className="label text-ink-2">Plan</h2>
            {state.plan?.length ? (
              <PlanList plan={state.plan} />
            ) : (
              <p className="text-sm text-ink-3">No job running.</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="label text-ink-2">Work orders</h2>
            <WorkOrderList items={orders(state)} className="border border-line" />
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="label text-ink-2">This setup</h2>
            <SetupNote meta={meta} />
          </div>
        </aside>
      </main>
    </div>
  );
}
