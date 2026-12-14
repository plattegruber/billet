// Setup 5 · Digest. The factory works at night; the foreman writes once a day. The morning is a letter and a short
// stack of decisions, answered in any order over coffee, and the answers shape tonight's shift.
import { useEffect } from "react";
import { type ChatQuestion, type ChatState, type ChatTool, type TimelineRow } from "@/core";
import { Meter, Panel, Timeline } from "@/react";
import type { Ask, Beat, Script } from "./engine";
import { SetupBar, SetupNote, foremanStatus, useTheme, type SetupMeta } from "./frame";
import { Composer, Transcript } from "./transcript";
import { useForeman } from "./use-foreman";

export const meta: SetupMeta = {
  id: "digest",
  code: "S-05",
  title: "Digest",
  who: "A senior engineer with a busy day job.",
  why: "Doesn't want a factory that taps them on the shoulder. The crew works overnight; at 07:30 the foreman writes one letter with a short stack of decisions. Ten minutes over coffee, then the shed waits for tonight.",
  facts: [
    { label: "Device", value: "Tablet at breakfast" },
    { label: "Pings", value: "One letter a day, 07:30" },
    { label: "Crew", value: "Runs 22:00–07:00 only" },
    { label: "Merges", value: "Decided in the morning, shipped at night" },
    { label: "Budget", value: "$8 a night" },
  ],
  tags: ["async", "once a day", "night shift"],
};

const LETTER = `**Tuesday, 15 December**

Good morning. While you slept the crew ran from 22:00 to 06:40.

- **Shipped 9 changes.** Six merged on their own under your rules: four dependency bumps and two docs pages.
- **Spent $6.80** of the night's $8.
- **One surprise:** the \`pydantic\` bump broke a validator in \`garden-pi\`. janitor reverted it and filed WO-441.

Four things need you. Answer them in any order; nothing moves until tonight.`;

const ASKS: Ask[] = [
  {
    title: "Merge PR 419 · split transactions lose a cent?",
    detail: "ledger · 212 tests pass · +4 −1 · built by smith-b",
    options: [
      { id: "merge", label: "Merge tonight", intent: "allow" },
      { id: "hold", label: "Hold", intent: "neutral" },
      { id: "back", label: "Send back", intent: "reject" },
    ],
  },
  {
    title: "garden-pi's warm-up test failed three nights running",
    detail:
      "It times out right after the Pi reboots. Quarantine it until WO-423 fixes the probe, or keep it and let the night shift retry.",
    options: [
      { id: "quarantine", label: "Quarantine it", intent: "allow" },
      { id: "keep", label: "Keep retrying", intent: "neutral" },
    ],
  },
  {
    title: "Tonight's budget",
    detail: "The monthly dependency sweep is due: 6 repos, about $5 on its own.",
    options: [
      { id: "8", label: "$8, as usual", intent: "allow" },
      { id: "12", label: "$12, sweep everything", intent: "neutral" },
      { id: "4", label: "$4, essentials only", intent: "neutral" },
    ],
  },
  {
    title: "The garden-build post for the blog is drafted",
    detail:
      "scribe wrote 900 words from the commit history and the photos in /garden. Publish tonight, or leave it for you to edit?",
    options: [
      { id: "draft", label: "Leave as a draft", intent: "allow" },
      { id: "publish", label: "Publish tonight", intent: "neutral" },
    ],
  },
];

const WORDS: Record<string, string> = {
  merge: "PR 419 merges tonight",
  hold: "PR 419 waits",
  back: "PR 419 goes back to smith-b",
  quarantine: "the warm-up test is quarantined",
  keep: "the warm-up test keeps its retries",
  "8": "the budget stays at $8",
  "12": "the budget is $12, with the full sweep",
  "4": "the budget is $4: merges and the flaky fix only",
  draft: "the post stays a draft",
  publish: "the post goes up at 06:00",
};

const decisions: Beat[] = [
  {
    asks: ASKS,
    then: (picks) => {
      const said = picks.filter((p): p is string => !!p).map((p) => WORDS[p]);
      return [
        { say: `Thanks. So: ${said.join("; ")}.` },
        {
          tool: {
            id: "s",
            title: "Scheduled tonight's shift",
            kind: "other",
            ms: 700,
            output: "22:00 → 06:40 · 4 jobs",
          },
        },
        { say: "Tonight's schedule is below. Anything else for the night, say it here; otherwise see you at 07:30." },
      ];
    },
  },
];

const script: Script = {
  history: [{ beats: [{ say: LETTER }] }],
  replies: [
    {
      match: /\b(shipped|what (did|got)|yesterday|last night)\b/i,
      beats: [
        {
          say: "Last night's nine:\n\n1. ledger · `--json` on every report\n2. ledger · clap 4.6 → 4.7\n3. blog · RSS keeps emoji titles\n4. blog · astro 5.15\n5. homelab · nixpkgs 26.11\n6. homelab · k3s notes page\n7. recipe-box · tailwind 4.4\n8. dotfiles · lazy-load zsh plugins\n9. recipe-box · import-format docs",
        },
      ],
    },
  ],
  fallback: (text) => [
    {
      tool: { id: "n", title: `Tonight: ${text.length > 60 ? text.slice(0, 58) + "…" : text}`, kind: "other", ms: 500 },
    },
    { say: "Noted for tonight's shift. You'll find how it went in tomorrow's letter." },
  ],
};

const answer = (state: ChatState, title: string) =>
  state.items.find((i): i is ChatQuestion => i.kind === "question" && i.title === title)?.answer;
const picked = (state: ChatState, ask: Ask) => {
  const a = answer(state, ask.title);
  return a?.type === "option" ? a.optionId : undefined;
};

function tonight(state: ChatState): TimelineRow[] {
  const [pr, flaky, budget, post] = ASKS.map((a) => picked(state, a));
  const extra = state.items.filter((i): i is ChatTool => i.kind === "tool" && i.title.startsWith("Tonight: "));
  const rows: TimelineRow[] = [
    { id: "backup", label: "Verify backups", start: 22, end: 22.8, status: "queued" },
    pr === "merge"
      ? { id: "pr", label: "Merge PR 419", start: 22.8, end: 23.3, status: "queued" }
      : pr === "back"
        ? { id: "pr", label: "Rework PR 419", start: 22.8, end: 24.5, status: "queued" }
        : null,
    budget !== "4"
      ? {
          id: "sweep",
          label: budget === "12" ? "Sweep 6 repos" : "Sweep 3 repos",
          start: 26,
          end: budget === "12" ? 28.6 : 27.2,
          status: "queued",
        }
      : null,
    { id: "probe", label: "Fix warm-up probe", start: 24, end: 25.6, status: "queued" },
    flaky === "quarantine" ? { id: "q", label: "Quarantine test", start: 23.3, end: 23.6, status: "queued" } : null,
    post === "publish" ? { id: "post", label: "Publish garden post", start: 30, end: 30.3, status: "queued" } : null,
    ...extra.map((t, i) => ({
      id: t.id,
      label: t.title.slice(9),
      start: 28.8 + i * 0.4,
      end: 29.6 + i * 0.4,
      status: "queued" as const,
    })),
    { id: "letter", label: "Write the morning letter", start: 30.6, end: 31, status: "queued", after: ["probe"] },
  ].filter((r): r is TimelineRow => !!r);
  return rows;
}

let asked = false;

export function View() {
  const [dark, setDark] = useTheme();
  const { store, runner, state, busy, waiting } = useForeman(meta.id, script);
  const decided = ASKS.filter((a) => picked(state, a)).length;
  const scheduled = state.items.some(
    (i) => i.kind === "tool" && i.title === "Scheduled tonight's shift" && i.status === "done",
  );
  const lamp = foremanStatus(busy, waiting);

  // The letter is there when you arrive; the decisions follow it in.
  useEffect(() => {
    if (asked) return;
    const t = window.setTimeout(() => {
      if (asked) return;
      asked = true;
      void runner.push(decisions);
    }, 600);
    return () => window.clearTimeout(t);
  }, [runner]);

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <header className="sticky top-0 z-10 border-b border-ink bg-paper px-4">
        <SetupBar
          meta={meta}
          status={lamp.status}
          statusLabel={lamp.label}
          dark={dark}
          setDark={setDark}
          className="mx-auto max-w-5xl"
        />
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-8 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section aria-label="This morning's letter">
            <Transcript state={state} store={store} />
          </section>
          {scheduled && (
            <Panel level={2} code="N-01" title="Tonight">
              <Timeline
                label="Tonight's shift, 22:00 to 07:00, shaped by this morning's answers"
                start={22}
                end={31}
                ticks={[22, 24, 26, 28, 30].map((at) => ({ at, label: `${String(at % 24).padStart(2, "0")}:00` }))}
                format={(t) =>
                  `${String(Math.floor(t) % 24).padStart(2, "0")}:${String(Math.round((t % 1) * 60)).padStart(2, "0")}`
                }
                rows={tonight(state)}
              />
            </Panel>
          )}
          <Composer
            busy={busy}
            onSend={(t) => void runner.send(t)}
            onStop={runner.stop}
            placeholder="Anything for tonight's shift?"
            suggestions={
              scheduled
                ? ["Also renew the TLS cert on the rack", "What shipped last night?"]
                : ["What shipped last night?"]
            }
          />
        </div>
        <aside aria-label="About this setup" className="flex flex-col gap-6 lg:sticky lg:top-20 lg:self-start">
          <div className="flex flex-col gap-2">
            <Meter
              label="Decisions"
              value={decided / ASKS.length}
              valueLabel={`${decided} of ${ASKS.length}`}
              tone={decided === ASKS.length ? "ok" : "neutral"}
            />
            <p className="text-xs text-ink-3">
              {decided === ASKS.length ? "All decided. See you at 07:30." : "Answer in any order."}
            </p>
          </div>
          <SetupNote meta={meta} />
        </aside>
      </main>
    </div>
  );
}
