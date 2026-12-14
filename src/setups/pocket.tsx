// Setup 1 · Pocket. The whole factory is a chat on a phone: the foreman only speaks when something needs a decision,
// and every decision is one tap. Diffs open in a bottom sheet.
import { useEffect, useState } from "react";
import { type ChatTool, type PipelineStage } from "@/core";
import { Button, Diff, Dialog, Pipeline, ScrollFollow } from "@/react";
import { BACKLOG, guessRepo } from "../factory/content";
import type { Beat, Script } from "./engine";
import { SetupBar, SetupNote, foremanStatus, useTheme, type SetupMeta } from "./frame";
import { Composer, Transcript } from "./transcript";
import { useForeman } from "./use-foreman";

export const meta: SetupMeta = {
  id: "pocket",
  code: "S-01",
  title: "Pocket",
  who: "A parent of a toddler with a long bus ride.",
  why: "Never at a desk when the factory needs them, so the foreman lives in a phone chat, speaks only when there is a decision to make, and every decision is one tap.",
  facts: [
    { label: "Device", value: "Phone, mostly one-handed" },
    { label: "Pings", value: "Only for decisions; quiet 21:00–07:30" },
    { label: "Crew", value: "3 agents on the small tier" },
    { label: "Merges", value: "Deps and docs on their own; the rest by tap" },
    { label: "Budget", value: "$5 a day" },
  ],
  tags: ["phone", "one tap", "quiet hours"],
};

const scale = BACKLOG.find((t) => t.title.startsWith("Scale ingredient"))!.change!;
let workOrder = 431;

const ping: Beat[] = [
  {
    tool: { id: "t", title: "Ran recipe-box tests", kind: "execute", ms: 1600, output: "96 passed · 0 failed · 14.2s" },
  },
  {
    say: "PR 422 is ready: **scale ingredient amounts by servings**. It rounds to amounts a cook can actually measure (⅓, ½, ¾).",
  },
  {
    tool: {
      id: "d",
      title: "src/scale.ts",
      kind: "edit",
      ms: 200,
      diff: { path: scale.path, old: scale.old, next: scale.next },
    },
  },
  {
    ask: {
      title: "Merge PR 422?",
      detail: "recipe-box · 96 tests pass · built by smith-a",
      options: [
        { id: "merge", label: "Merge", intent: "allow" },
        { id: "later", label: "Tonight", intent: "neutral" },
        { id: "no", label: "Send back", intent: "reject" },
      ],
    },
    then: {
      merge: [
        {
          tool: {
            id: "m",
            title: "Merged PR 422 into main",
            kind: "execute",
            ms: 900,
            output: "deploy started · recipe-box.home",
          },
        },
        { say: "Merged. The servings picker is on the family site in about two minutes." },
      ],
      later: [{ say: "Okay. I'll bring it back at 21:00, after bedtime." }],
      no: [
        { say: "Sent back to smith-a. Tell me what was wrong and I'll pass it on, or I'll ask smith-a to look again." },
      ],
    },
  },
];

const script: Script = {
  history: [
    {
      beats: [
        {
          say: "Morning. Overnight I shipped **4** things: two dependency bumps, the RSS fix and a docs page. Two things need you this morning; the first is ready now.",
        },
        {
          ask: {
            title: "Merge PR 418 · skip watering when rain is forecast?",
            detail: "garden-pi · 41 tests pass · +4 −1",
            options: [
              { id: "merge", label: "Merge", intent: "allow" },
              { id: "later", label: "Tonight", intent: "neutral" },
            ],
          },
          pick: "merge",
          then: { merge: [{ say: "Merged. The valve sits out tonight's rain." }] },
        },
      ],
    },
    {
      user: "what else is moving?",
      beats: [
        {
          say: "Three things:\n\n- **recipe-box** · scale ingredients by servings, *in test*\n- **ledger** · import OFX statements, *building*\n- **homelab** · page you when the UPS battery is low, *queued*\n\nI'll ping you when the recipe change is ready.",
        },
      ],
    },
  ],
  replies: [
    {
      match: /\b(open|moving|waiting|status|what'?s|left)\b/i,
      beats: [
        {
          say: "Right now:\n\n- **ledger** · OFX import, *building* (smith-b, about 20 min)\n- **homelab** · UPS alert, *queued*\n\nNothing is waiting on you.",
        },
      ],
    },
    {
      match: /\b(quiet|snooze|mute|tomorrow|later|stop pinging)\b/i,
      beats: [
        { tool: { id: "q", title: "Quiet hours until 07:30", kind: "other", ms: 400 } },
        {
          say: "Done: **quiet until 07:30 tomorrow.** The night shift still runs. Anything that needs you waits here, oldest first.",
        },
      ],
    },
  ],
  fallback: (text) => {
    const n = workOrder++;
    const repo = guessRepo(text);
    return [
      { tool: { id: "f", title: `Filed WO-${n} in ${repo}`, kind: "other", ms: 600 } },
      {
        say: `Filed it in \`${repo}\`. A builder picks it up in about ten minutes. You'll hear from me when there's something to tap, not before.`,
      },
    ];
  },
};

let pinged = false;

export function View() {
  const [dark, setDark] = useTheme();
  const [sheet, setSheet] = useState<ChatTool>();
  const { store, runner, state, busy, waiting } = useForeman(meta.id, script);
  const quiet = state.items.some((i) => i.kind === "tool" && i.title.startsWith("Quiet hours"));
  const lamp = foremanStatus(busy, waiting);

  // A few seconds in, the foreman has something for you: that is the whole point of this setup.
  useEffect(() => {
    if (pinged) return;
    const t = window.setTimeout(() => {
      if (pinged || store.get().turn === "running") return;
      pinged = true;
      void runner.push(ping);
    }, 3500);
    return () => window.clearTimeout(t);
  }, [store, runner]);

  const merged = state.items.some((i) => i.kind === "tool" && i.title.startsWith("Merged PR 422"));
  const stages: PipelineStage[] = [
    { id: "build", label: "Build", status: "running", detail: "1" },
    { id: "test", label: "Test", status: merged ? "idle" : "done", detail: merged ? "0" : "1" },
    { id: "you", label: "You", status: waiting ? "blocked" : "idle", detail: String(waiting) },
    { id: "ship", label: "Ship", status: "done", detail: merged ? "6" : "5" },
  ];

  const phone = (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <div className="flex flex-col gap-2 border-b border-line px-3 py-2">
        <div className="flex items-center justify-between text-xs">
          <span className="label text-ink-2">Foreman</span>
          <span className="num text-ink-3">{quiet ? "quiet until 07:30" : "$2.10 of $5 today"}</span>
        </div>
        <Pipeline size="sm" stages={stages} />
      </div>
      <ScrollFollow label="Conversation with the foreman" className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <Transcript state={state} store={store} look="bubbles" onOpen={setSheet} />
      </ScrollFollow>
      <div className="border-t border-line p-3">
        <Composer
          busy={busy}
          onSend={(t) => void runner.send(t)}
          onStop={runner.stop}
          placeholder="Message the foreman"
          suggestions={["What's moving?", "Quiet until tomorrow", "Add a tip jar to the blog"]}
          look="bubbles"
        />
      </div>
    </div>
  );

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
      {/* On a phone the chat is the page; on a bigger screen it sits in a phone-sized frame beside the notes. */}
      <main className="flex min-h-0 flex-1 md:items-start md:justify-center md:gap-12 md:px-6 md:py-10">
        <div className="flex h-[calc(100dvh-3.1rem)] w-full flex-col md:h-[760px] md:w-[390px] md:shrink-0 md:border md:border-ink md:shadow-plate">
          {phone}
        </div>
        <aside className="hidden max-w-sm flex-col gap-6 pt-2 md:flex" aria-label="About this setup">
          <SetupNote meta={meta} />
          <p className="text-sm leading-6 text-ink-3">
            Give it a few seconds: the foreman pings when PR 422 is ready. Tap a change to open it in a sheet.
          </p>
        </aside>
      </main>
      <Dialog
        open={!!sheet}
        onClose={() => setSheet(undefined)}
        side="bottom"
        title={sheet?.title ?? ""}
        footer={<Button onClick={() => setSheet(undefined)}>Close</Button>}
      >
        {sheet?.content.map((c) =>
          c.type === "diff" ? <Diff key={c.path} path={c.path} oldText={c.oldText} newText={c.newText} /> : null,
        )}
      </Dialog>
    </div>
  );
}
