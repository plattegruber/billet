import { useEffect, useRef, useState, type FormEvent } from "react";
import { CODE_INLINE_CLASS, firstInvalid, readSchemaForm, type ChatAnswer, type Status } from "@/core";
import {
  Button,
  Chat,
  ChatComposer,
  ChatPlan,
  ChatQuestion,
  CodeBlock,
  Icon,
  Panel,
  SchemaForm,
  ScrollFollow,
  useChat,
} from "@/react";
import {
  CHAT_TEXT,
  CHAT_WIRING,
  CHAT_WIRING_REACT,
  FORM_FIELDS,
  PLAN_SPECIMEN,
  QUESTION_SPECIMENS,
  wireBody,
  WIRE_KIND,
} from "./chat-samples";
import { pageChatSim } from "./chat-sim";
import { Caption, Section } from "./parts";

/**
 * The Chat section of the docs page. The one primary button of the section is in the live chat (Send, or the
 * question that waits): the specimens beside it are drawn without one, and Replay and Read values are secondary.
 */
export function ChatSection() {
  return (
    <Section id="chat" code="06" title="Chat" lede={CHAT_TEXT.lede}>
      <div className="grid gap-4 md:grid-cols-3">
        <LiveChat />
        <Panel code="CH-03" title="Chat question" className="md:col-span-3">
          <QuestionsDemo />
        </Panel>
        <Panel code="CH-04" title="Chat plan · Chat composer">
          <PartsDemo />
        </Panel>
        <Panel code="CH-05" title="Schema form" className="md:col-span-2">
          <SchemaDemo />
        </Panel>
        <Panel code="CH-06" title="Wiring" className="md:col-span-3">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-sm leading-6 text-ink-2">
                The store takes what the agent sends; <code className={CODE_INLINE_CLASS}>connectAcpChat</code> sends
                what the reader does. A question is a request the agent waits on: the store keeps it open until{" "}
                <code className={CODE_INLINE_CLASS}>chat.answer</code> is called, and the answer is the response.
              </p>
              <CodeBlock code={CHAT_WIRING} title="session.ts" language="ts" copy />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-sm leading-6 text-ink-2">
                The component holds no chat of its own. Give each session its own{" "}
                <code className={CODE_INLINE_CLASS}>key</code>, so a draft or a half-filled form is not carried into the
                next one.
              </p>
              <CodeBlock code={CHAT_WIRING_REACT} title="AgentChat.tsx" language="tsx" copy />
            </div>
          </div>
        </Panel>
      </div>
    </Section>
  );
}

/** The session starts once: when the chat first comes into view, whichever render that is. */
let started = false;

function LiveChat() {
  const sim = pageChatSim();
  const state = useChat(sim.chat);
  const received = useChat(sim.received);
  const frame = useRef<HTMLDivElement>(null);
  // a new session is a new chat: the key drops the draft and any half-filled form of the one before
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (started) return;
    const seen = new IntersectionObserver((entries) => {
      if (started || !entries.some((entry) => entry.isIntersecting)) return;
      started = true;
      seen.disconnect();
      void sim.restart();
    });
    seen.observe(frame.current!);
    return () => seen.disconnect();
  }, [sim]);
  const replay = () => {
    started = true;
    setRun((n) => n + 1);
    void sim.restart();
  };
  return (
    <>
      <Panel
        code="CH-01"
        title="Chat · a scripted session"
        className="md:col-span-2"
        actions={
          <Button size="sm" onClick={replay} data-chat-replay>
            <Icon name="refresh" />
            {CHAT_TEXT.replay}
          </Button>
        }
      >
        <div ref={frame} className="h-[40rem]">
          <Chat
            key={run}
            level={4}
            state={state}
            label={CHAT_TEXT.label}
            onSubmit={sim.link.send}
            onStop={sim.link.stop}
            onAnswer={sim.chat.answer}
            onOptionChange={sim.link.setOption}
          />
        </div>
      </Panel>
      <Panel code="CH-02" title="What the agent received" flush fill className="max-md:h-64">
        <ScrollFollow label="What the agent received" className="absolute inset-0" data-chat-wire>
          {received.length === 0 ? (
            <p className="px-3.5 py-3 text-sm text-ink-3">{CHAT_TEXT.wireEmpty}</p>
          ) : (
            <ol>
              {received.map((entry, n) => (
                <li key={n} className="flex flex-col gap-0.5 border-b border-line px-3.5 py-2 last:border-b-0">
                  <span className="flex items-baseline gap-2">
                    <span className="label text-ink-3">{WIRE_KIND[entry.kind]}</span>
                    <span className="num text-xs text-ink">{entry.method}</span>
                  </span>
                  <span className="num text-[11.5px] leading-[18px] break-all text-ink-2">{wireBody(entry)}</span>
                </li>
              ))}
            </ol>
          )}
        </ScrollFollow>
      </Panel>
    </>
  );
}

function QuestionsDemo() {
  const [said, setSaid] = useState<string>();
  const answer = (questionId: string, value: ChatAnswer) =>
    setSaid(`onAnswer("${questionId}", ${JSON.stringify(value)})`);
  const { permission, form, page, awaiting, unsupported, settled } = QUESTION_SPECIMENS;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Caption>{CHAT_TEXT.open}</Caption>
        <span className="num min-w-0 text-[11px] break-all text-ink-3" data-chat-said>
          {said ?? CHAT_TEXT.said}
        </span>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
        <ChatQuestion question={permission} onAnswer={answer} />
        <ChatQuestion question={form} onAnswer={answer} />
        <div className="flex min-w-0 flex-col gap-4">
          <ChatQuestion question={page} onAnswer={answer} onOpen={() => undefined} />
          <ChatQuestion question={awaiting} onAnswer={answer} onOpen={() => undefined} />
          <ChatQuestion question={unsupported} onAnswer={answer} />
        </div>
      </div>
      <Caption>{CHAT_TEXT.settled}</Caption>
      <ul className="flex flex-col gap-2">
        {settled.map((question) => (
          <li key={question.id} className="min-w-0">
            <ChatQuestion question={question} onAnswer={answer} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PartsDemo() {
  const [turn, setTurn] = useState<Status>("idle");
  const [sent, setSent] = useState<string>();
  return (
    <div className="flex flex-col gap-4">
      <Caption>{CHAT_TEXT.plan}</Caption>
      <ChatPlan entries={PLAN_SPECIMEN} />
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Caption>{CHAT_TEXT.composer}</Caption>
        {sent !== undefined && <span className="num min-w-0 text-[11px] break-all text-ink-3">{sent}</span>}
      </div>
      <ChatComposer
        turn={turn}
        questions={1}
        label={CHAT_TEXT.composerLabel}
        onSubmit={(text) => {
          setSent(`onSubmit(${JSON.stringify(text)})`);
          setTurn("running");
        }}
        onStop={() => {
          setSent("onStop()");
          setTurn("idle");
        }}
      />
    </div>
  );
}

function SchemaDemo() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [read, setRead] = useState<string>();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = readSchemaForm(event.currentTarget, FORM_FIELDS);
    setErrors(result.errors);
    setRead(result.valid ? JSON.stringify(result.values) : undefined);
    if (!result.valid) firstInvalid(event.currentTarget, FORM_FIELDS, result.errors)?.focus();
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label={CHAT_TEXT.form}>
      <Caption>{CHAT_TEXT.form}</Caption>
      <SchemaForm fields={FORM_FIELDS} errors={errors} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">{CHAT_TEXT.read}</Button>
        <span className="num min-w-0 text-[11px] break-all text-ink-3" data-chat-read>
          {read ?? CHAT_TEXT.readHint}
        </span>
      </div>
    </form>
  );
}
