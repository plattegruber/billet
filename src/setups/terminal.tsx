// Setup 2 · Terminal. One prompt, terse answers, slash commands for the things done fifty times a day, and plain
// words for everything else. Tool calls read as log lines; nothing is hidden behind a click.
import { useState } from "react";
import { Disclosure, Kbd, ScrollFollow } from "@/react";
import { BACKLOG, guessRepo } from "../factory/content";
import { EDITS } from "./canned";
import type { Beat, Script } from "./engine";
import { SetupBar, SetupNote, foremanStatus, useTheme, type SetupMeta } from "./frame";
import { Composer, Transcript } from "./transcript";
import { useForeman } from "./use-foreman";

export const meta: SetupMeta = {
  id: "terminal",
  code: "S-02",
  title: "Terminal",
  who: "A backend engineer who lives in tmux.",
  why: "Wants one prompt and short answers. Slash commands cover what they do fifty times a day; anything else is plain words, and every tool call is printed so nothing happens out of sight.",
  facts: [
    { label: "Device", value: "A tmux pane on the desktop" },
    { label: "Pings", value: "None. Checks /queue when it suits them" },
    { label: "Crew", value: "4 agents on the big tier" },
    { label: "Merges", value: "Only by /merge" },
    { label: "Budget", value: "$10 a day, hard stop" },
  ],
  tags: ["keyboard", "slash commands", "dark"],
  dark: true,
};

const COMMANDS = [
  { name: "/status", detail: "every station, its work and its agent" },
  { name: "/queue", detail: "what is waiting on you" },
  { name: "/diff", detail: "show a change · /diff 419" },
  { name: "/merge", detail: "merge a pull request · /merge 419" },
  { name: "/budget", detail: "today's spend against the cap" },
  { name: "/night", detail: "what the night shift will do" },
  { name: "/clear", detail: "clear the screen" },
  { name: "/help", detail: "this list" },
];

const split = BACKLOG.find((t) => t.title.startsWith("Split transactions"))!.change!;

const STATUS = `STATION  STATE    WIP  AGENT
inbox    queued     2  -
spec     running    1  foreman
build    running    2  smith-a smith-b
test     idle       0  inspector
you      waiting    1  -
ship     done       7  scribe`;

let next = 432;

const script: Script = {
  history: [
    {
      user: "/status",
      beats: [
        { tool: { id: "s", title: "shed status", kind: "execute", ms: 200, output: STATUS } },
        { say: "1 waiting on you: `/diff 419`." },
      ],
    },
    {
      user: "why was garden-pi red at 2am",
      beats: [
        { think: "Check the night log for garden-pi, then the test that failed." },
        {
          tool: {
            id: "g",
            title: "rg -n FAIL logs/night/garden-pi.log",
            kind: "search",
            ms: 300,
            output: "02:14:07 FAIL test_sensor_warmup (timeout 2.0s)\n02:14:31 PASS test_sensor_warmup (retry 1)",
          },
        },
        { tool: { id: "r", title: "read garden/sensors.py", kind: "read", ms: 200 } },
        {
          say: "Flaky: `test_sensor_warmup` timed out once right after the Pi rebooted, then passed. The probe needs ~500 ms after power-on. WO-423 fixes it and is in build now.",
        },
      ],
    },
  ],
  replies: [
    {
      match: /^\/help\b/,
      beats: [
        { say: COMMANDS.map((c) => `- \`${c.name}\` ${c.detail}`).join("\n") + "\n\nAnything else is plain words." },
      ],
    },
    {
      match: /^\/status\b/,
      beats: [{ tool: { id: "s", title: "shed status", kind: "execute", ms: 250, output: STATUS } }],
    },
    {
      match: /^\/queue\b/,
      beats: [
        {
          tool: {
            id: "q",
            title: "shed queue",
            kind: "execute",
            ms: 250,
            output:
              "PR   REPO    AGE  TESTS  TITLE\n419  ledger  61m  212/212  Split transactions lose a cent when rounding",
          },
        },
      ],
    },
    {
      match: /^\/diff\b/,
      beats: (t) => {
        const n = /\d+/.exec(t)?.[0] ?? "419";
        return [
          {
            tool: {
              id: "d",
              title: `gh pr diff ${n}`,
              kind: "read",
              ms: 300,
              diff: { path: split.path, old: split.old, next: split.next },
            },
          },
          { say: `\`/merge ${n}\` to ship it.` },
        ];
      },
    },
    {
      match: /^\/merge\b/,
      beats: (t) => {
        const n = /\d+/.exec(t)?.[0] ?? "419";
        return [
          {
            tool: {
              id: "m",
              title: `gh pr merge ${n} --squash`,
              kind: "execute",
              ms: 900,
              output: `✓ Squashed and merged pull request ${n}\n✓ Deleted branch shed/${n}`,
            },
          },
          { say: "Merged. scribe tagged `ledger v0.8.3`." },
        ];
      },
    },
    {
      match: /^\/budget\b/,
      beats: [
        {
          tool: {
            id: "b",
            title: "shed budget",
            kind: "execute",
            ms: 200,
            output: "today   $4.12 / $10.00  ████████░░░░░░░░░░░░  41%\nweek   $31.80\nper PR  $0.48",
          },
        },
      ],
    },
    {
      match: /^\/night\b/,
      beats: [
        {
          tool: {
            id: "n",
            title: "shed night",
            kind: "execute",
            ms: 200,
            output:
              "23:00  verify restic snapshots      inspector\n02:00  dependency sweep, 6 repos    janitor\n03:30  flaky-test hunt             inspector\n06:45  morning brief               foreman",
          },
        },
      ],
    },
    { match: /^\/clear\b/, beats: [{ effect: "clear" }] },
    { match: /^\//, beats: (t) => [{ say: `Unknown command \`${t.split(/\s/)[0]}\`. \`/help\` lists them.` }] },
  ],
  fallback: (text) => {
    const repo = guessRepo(text);
    const e = EDITS[repo];
    const n = next++;
    const beats: Beat[] = [
      { think: `Find where this lives in ${repo}, make the smallest change, run the tests.` },
      {
        tool: {
          id: "s",
          title: `rg -n -l "${text.split(/\s+/).slice(-1)[0].slice(0, 16)}" ${repo}/`,
          kind: "search",
          ms: 350,
          output: e.path,
        },
      },
      { tool: { id: "r", title: `read ${e.path}`, kind: "read", ms: 250 } },
      {
        tool: {
          id: "e",
          title: `edit ${e.path}`,
          kind: "edit",
          ms: 700,
          diff: { path: e.path, old: e.old, next: e.next },
        },
      },
      { tool: { id: "t", title: "run tests", kind: "execute", ms: 1100, output: e.tests } },
      { say: `Done on \`shed/${n}\`. \`/diff ${n}\` to look, \`/merge ${n}\` to ship.` },
    ];
    return beats;
  },
};

export function View() {
  const [dark, setDark] = useTheme(meta.dark);
  const [draft, setDraft] = useState("");
  const { store, runner, state, busy, waiting } = useForeman(meta.id, script, (name) => {
    if (name === "clear") window.setTimeout(() => store.reset(), 0);
  });
  const lamp = foremanStatus(busy, waiting);
  const merged = state.items.some((i) => i.kind === "tool" && i.title.startsWith("gh pr merge 419"));
  const matching = draft.startsWith("/") ? COMMANDS.filter((c) => c.name.startsWith(draft.split(/\s/)[0])) : [];

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="border-b border-ink px-4">
        <SetupBar
          meta={meta}
          status={lamp.status}
          statusLabel={lamp.label}
          dark={dark}
          setDark={setDark}
          className="mx-auto max-w-6xl"
        />
      </header>
      <main className="mx-auto grid w-full max-w-6xl min-h-0 flex-1 gap-6 px-4 py-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section
          aria-label="Foreman session"
          className="flex h-[calc(100dvh-5.5rem)] min-h-[480px] flex-col border border-line bg-sunk"
        >
          <p className="num flex flex-wrap gap-x-3 border-b border-line px-3 py-1.5 text-xs text-ink-3">
            <span className="text-ink">shed</span>
            <span>│ 3 running</span>
            <span className={merged ? "" : "text-signal-ink"}>│ {merged ? 0 : 1} for you</span>
            <span>│ $4.12/$10</span>
            <span>│ big tier</span>
          </p>
          <ScrollFollow label="Session transcript" className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            <Transcript state={state} store={store} look="terminal" />
          </ScrollFollow>
          <div className="flex flex-col gap-2 border-t border-line p-3">
            {matching.length > 0 && (
              <ul className="num flex flex-col gap-0.5 text-xs" aria-label="Matching commands">
                {matching.map((c) => (
                  <li key={c.name}>
                    <span className="text-ink">{c.name}</span> <span className="text-ink-3">{c.detail}</span>
                  </li>
                ))}
              </ul>
            )}
            <Composer
              busy={busy}
              look="terminal"
              autoFocus
              onDraft={setDraft}
              onSend={(t) => void runner.send(t)}
              onStop={runner.stop}
              placeholder="/help, or say what you want"
              suggestions={["/queue", "/diff 419", "/merge 419", "make recipe search ignore case"]}
              hint={
                <>
                  <Kbd>↑</Kbd> history · <Kbd>Enter</Kbd> send
                </>
              }
            />
          </div>
        </section>
        <aside aria-label="About this setup" className="hidden xl:block">
          <SetupNote meta={meta} />
        </aside>
        <Disclosure summary={<span className="label">About this setup</span>} className="xl:hidden">
          <SetupNote meta={meta} />
        </Disclosure>
      </main>
    </div>
  );
}
