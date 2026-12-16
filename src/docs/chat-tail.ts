/**
 * A chat without ACP, for both docs pages: an app that is handed whole messages, as one that polls its backend for
 * the tail of a session is. The "backend" here is a list in memory that a timer adds to and grows; every change is
 * handed to the store whole, the way each poll would be (`upsertMessages`). Also the words and timings of the
 * simulated dictation in the composer: there is no microphone on a docs page.
 */
import { createChat, upsertMessages, type ChatMessageInput, type ChatStore } from "@/core";

export const CHAT_TAIL_TEXT = {
  lede: "A chat without ACP, for an app with no stream to map: it is handed whole messages (here, by a simulated poll) and keeps a turn running while it waits for the reply. Its composer holds the app's own things: a context chip, a Dictate button, and the line under the box while it records. The draft is the app's too (`draft` with `onDraftChange`): when dictation stops, the transcript is written into the box. Typing a slash lists the app's commands above it.",
  label: "Chat about a work order",
  context: "About: WO-1093",
  remove: "Remove the context About: WO-1093",
  dictate: "Dictate",
};

/** What the reader is told under the box while the app owns the composer's state. */
export function dictationHint(state: Dictation, seconds: number): string | undefined {
  if (state === "recording")
    return `Recording · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}. Press Dictate again to finish.`;
  if (state === "transcribing") return "Transcribing… Simulated: a sample sentence is written into the box.";
  return undefined;
}

/** What the simulated dictation hears. */
export const TRANSCRIPT = "Ask the platform team who can review the schema change today.";

/** The draft once a transcript comes in: added after what is there, with a space between. */
export function withTranscript(draft: string, transcript: string): string {
  if (draft.trim() === "") return transcript;
  return /\s$/.test(draft) ? `${draft}${transcript}` : `${draft} ${transcript}`;
}
export type Dictation = "idle" | "recording" | "transcribing";
/** How long the simulated transcription takes (ms). */
export const TRANSCRIBE_MS = 1200;

const HISTORY: ChatMessageInput[] = [
  { messageId: "w-1", from: "user", text: "What is holding up WO-1093?" },
  {
    messageId: "w-2",
    from: "agent",
    text: "The **migrate** step. It waits on a schema review, and the review has no one assigned.",
  },
];

const REPLIES = [
  "I asked the platform team for a reviewer. The migration stays queued until someone takes it; nothing else on the order is blocked.",
  "The fixture for the login test was stale. I regenerated it, and the suite is green on the branch.",
  "Done. The order moves to **verify** as soon as the reviewer signs off.",
];

export interface ChatTail {
  /** The store the `Chat` reads. */
  chat: ChatStore;
  /** The reader sent this: shown at once, and answered by the "backend" over the next few polls. */
  send(text: string, context?: string): void;
  /** Stops the timers. */
  dispose(): void;
}

/** A store fed by a simulated poll of whole messages. `pace` scales every pause (0.25: four times as fast). */
export function createChatTail({ pace = 1 }: { pace?: number } = {}): ChatTail {
  const chat = createChat();
  let backend = HISTORY;
  let replies = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  // each poll hands the store the backend's whole list
  const poll = () => chat.update((state) => upsertMessages(state, backend));
  const later = (ms: number, fn: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms * pace);
    timers.add(timer);
  };
  poll();
  return {
    chat,
    send(text, context) {
      // shown at once, and the turn runs until the app knows the reply is whole
      const turn = chat.startTurn([{ type: "text", text }]);
      const n = backend.length;
      const reply = `${context ? `${context}. ` : ""}${REPLIES[replies++ % REPLIES.length]}`;
      const words = reply.split(" ");
      later(500, () => {
        // the backend has the reader's message now, under its own id
        backend = [...backend, { messageId: `w-${n + 1}`, from: "user", text }];
        poll();
      });
      // the reply grows over a few polls: the same id, more text each time
      const steps = 4;
      for (let step = 1; step <= steps; step++)
        later(900 + step * 450, () => {
          const said = words.slice(0, Math.ceil((words.length * step) / steps)).join(" ");
          const message: ChatMessageInput = { messageId: `w-${n + 2}`, from: "agent", text: said };
          backend = backend.some((m) => m.messageId === message.messageId)
            ? backend.map((m) => (m.messageId === message.messageId ? message : m))
            : [...backend, message];
          poll();
          if (step === steps) chat.endTurn(turn, { kind: "stop", reason: "end_turn" });
        });
    },
    dispose() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}

let page: ChatTail | undefined;
/** The page's one chat of this kind, made the first time it is asked for. `?pace=` in the address scales it too. */
export function pageChatTail(): ChatTail {
  if (page) return page;
  const asked = Number(new URLSearchParams(globalThis.location?.search ?? "").get("pace") ?? "1");
  page = createChatTail({ pace: Number.isFinite(asked) && asked >= 0 ? asked : 1 });
  return page;
}

/** The wiring, as the docs show it. */
export const CHAT_TAIL_WIRING = `import { createChat, upsertMessages, type ChatMessageInput } from "@/core";

const chat = createChat();
let turn: number | undefined;

/** Each poll: the session's messages (or the last page of them) as { messageId, from, text }, and whether it still works. */
export function onPoll(messages: ChatMessageInput[], working: boolean) {
  chat.update((state) => upsertMessages(state, messages));
  if (turn !== undefined && !working) {
    chat.endTurn(turn, { kind: "stop", reason: "end_turn" });
    turn = undefined;
  }
}

/** The reader sent: show it now, and wait for the reply. */
export function send(text: string) {
  turn = chat.startTurn([{ type: "text", text }]);
  void postToBackend(text);
}`;

export const CHAT_TAIL_WIRING_REACT = `// the draft is the app's: a transcript is written into it when dictation stops
const [draft, setDraft] = useState("");

<Chat
  state={useChat(chat)}
  label="Chat about a work order"
  draft={draft}
  onDraftChange={setDraft}
  onSubmit={send}
  composerStart={<ContextChip />}
  composerEnd={<DictateButton />}
  composerHint={recording ? \`Recording · \${time}. Press Dictate again to finish.\` : undefined}
/>`;

export const CHAT_TAIL_WIRING_SVELTE = `<!-- the draft is the app's: a transcript is written into it when dictation stops -->
<Chat
  state={live.current}
  label="Chat about a work order"
  bind:draft
  onSubmit={send}
  composerHint={recording ? \`Recording · \${time}. Press Dictate again to finish.\` : undefined}
>
  {#snippet composerStart()}<ContextChip />{/snippet}
  {#snippet composerEnd()}<DictateButton />{/snippet}
</Chat>`;
