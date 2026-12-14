<script lang="ts" module>
  /** The session starts once: when the chat first comes into view. */
  let started = false;
</script>

<script lang="ts">
  // Chat: the same samples, copy and order as the React docs (src/docs/chat-section.tsx), through the Svelte shell.
  // The one primary button of the section is in the live chat (Send, or the question that waits): the specimens
  // beside it are drawn without one, and Replay and Read values are secondary.
  import { CODE_INLINE_CLASS, firstInvalid, readSchemaForm, type ChatAnswer, type Status } from "@/core";
  import {
    Button,
    Chat,
    ChatComposer,
    ChatPlan,
    ChatQuestion,
    chatState,
    CodeBlock,
    Icon,
    Panel,
    SchemaForm,
    ScrollFollow,
  } from "@/svelte";
  import {
    CHAT_TEXT,
    CHAT_WIRING,
    CHAT_WIRING_SVELTE,
    FORM_FIELDS,
    PLAN_SPECIMEN,
    QUESTION_SPECIMENS,
    wireBody,
    WIRE_KIND,
  } from "../docs/chat-samples";
  import { pageChatSim } from "../docs/chat-sim";
  import Section from "./Section.svelte";

  let { code }: { code: string } = $props();

  const sim = pageChatSim();
  const live = chatState(sim.chat);
  const received = chatState(sim.received);
  let frame: HTMLDivElement;
  // a new session is a new chat: the key drops the draft and any half-filled form of the one before
  let run = $state(0);
  $effect(() => {
    if (started) return;
    const seen = new IntersectionObserver((entries) => {
      if (started || !entries.some((entry) => entry.isIntersecting)) return;
      started = true;
      seen.disconnect();
      void sim.restart();
    });
    seen.observe(frame);
    return () => seen.disconnect();
  });
  function replay() {
    started = true;
    run++;
    void sim.restart();
  }

  const { permission, form, page, awaiting, unsupported, settled } = QUESTION_SPECIMENS;
  let said = $state<string>();
  const answer = (questionId: string, value: ChatAnswer) =>
    (said = `onAnswer("${questionId}", ${JSON.stringify(value)})`);

  let turn = $state<Status>("idle");
  let sent = $state<string>();

  let errors = $state.raw<Record<string, string>>({});
  let read = $state<string>();
  function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault();
    const result = readSchemaForm(event.currentTarget, FORM_FIELDS);
    errors = result.errors;
    read = result.valid ? JSON.stringify(result.values) : undefined;
    if (!result.valid) firstInvalid(event.currentTarget, FORM_FIELDS, result.errors)?.focus();
  }
</script>

{#snippet caption(text: string)}<span class="label text-ink-3">{text}</span>{/snippet}

<Section id="chat" {code} title="Chat" lede={CHAT_TEXT.lede}>
  <div class="grid gap-4 md:grid-cols-3">
    <Panel code="CH-01" title="Chat · a scripted session" class="md:col-span-2">
      {#snippet actions()}
        <Button size="sm" onclick={replay} data-chat-replay>
          <Icon name="refresh" />{CHAT_TEXT.replay}
        </Button>
      {/snippet}
      <div bind:this={frame} class="h-[40rem]">
        {#key run}
          <Chat
            level={4}
            state={live.current}
            label={CHAT_TEXT.label}
            onSubmit={sim.link.send}
            onStop={sim.link.stop}
            onAnswer={sim.chat.answer}
            onOptionChange={sim.link.setOption}
          />
        {/key}
      </div>
    </Panel>
    <Panel code="CH-02" title="What the agent received" flush fill class="max-md:h-64">
      <ScrollFollow label="What the agent received" class="absolute inset-0" data-chat-wire>
        {#if received.current.length === 0}
          <p class="px-3.5 py-3 text-sm text-ink-3">{CHAT_TEXT.wireEmpty}</p>
        {:else}
          <ol>
            {#each received.current as entry, n (n)}
              <li class="flex flex-col gap-0.5 border-b border-line px-3.5 py-2 last:border-b-0">
                <span class="flex items-baseline gap-2">
                  <span class="label text-ink-3">{WIRE_KIND[entry.kind]}</span>
                  <span class="num text-xs text-ink">{entry.method}</span>
                </span>
                <span class="num text-[11.5px] leading-[18px] break-all text-ink-2">{wireBody(entry)}</span>
              </li>
            {/each}
          </ol>
        {/if}
      </ScrollFollow>
    </Panel>

    <Panel code="CH-03" title="Chat question" class="md:col-span-3">
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {@render caption(CHAT_TEXT.open)}
          <span class="num min-w-0 text-[11px] break-all text-ink-3" data-chat-said>{said ?? CHAT_TEXT.said}</span>
        </div>
        <div class="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ChatQuestion question={permission} onAnswer={answer} />
          <ChatQuestion question={form} onAnswer={answer} />
          <div class="flex min-w-0 flex-col gap-4">
            <ChatQuestion question={page} onAnswer={answer} onOpen={() => undefined} />
            <ChatQuestion question={awaiting} onAnswer={answer} onOpen={() => undefined} />
            <ChatQuestion question={unsupported} onAnswer={answer} />
          </div>
        </div>
        {@render caption(CHAT_TEXT.settled)}
        <ul class="flex flex-col gap-2">
          {#each settled as question (question.id)}
            <li class="min-w-0"><ChatQuestion {question} onAnswer={answer} /></li>
          {/each}
        </ul>
      </div>
    </Panel>

    <Panel code="CH-04" title="Chat plan · Chat composer">
      <div class="flex flex-col gap-4">
        {@render caption(CHAT_TEXT.plan)}
        <ChatPlan entries={PLAN_SPECIMEN} />
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {@render caption(CHAT_TEXT.composer)}
          {#if sent !== undefined}<span class="num min-w-0 text-[11px] break-all text-ink-3">{sent}</span>{/if}
        </div>
        <ChatComposer
          {turn}
          questions={1}
          label={CHAT_TEXT.composerLabel}
          onSubmit={(text) => {
            sent = `onSubmit(${JSON.stringify(text)})`;
            turn = "running";
          }}
          onStop={() => {
            sent = "onStop()";
            turn = "idle";
          }}
        />
      </div>
    </Panel>

    <Panel code="CH-05" title="Schema form" class="md:col-span-2">
      <form novalidate onsubmit={submit} class="flex flex-col gap-4" aria-label={CHAT_TEXT.form}>
        {@render caption(CHAT_TEXT.form)}
        <SchemaForm fields={FORM_FIELDS} {errors} />
        <div class="flex flex-wrap items-center gap-3">
          <Button type="submit">{CHAT_TEXT.read}</Button>
          <span class="num min-w-0 text-[11px] break-all text-ink-3" data-chat-read>{read ?? CHAT_TEXT.readHint}</span>
        </div>
      </form>
    </Panel>

    <Panel code="CH-06" title="Wiring" class="md:col-span-3">
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="flex min-w-0 flex-col gap-2">
          <p class="text-sm leading-6 text-ink-2">
            The store takes what the agent sends; <code class={CODE_INLINE_CLASS}>connectAcpChat</code> sends what the
            reader does. A question is a request the agent waits on: the store keeps it open until
            <code class={CODE_INLINE_CLASS}>chat.answer</code> is called, and the answer is the response.
          </p>
          <CodeBlock code={CHAT_WIRING} title="session.ts" language="ts" copy />
        </div>
        <div class="flex min-w-0 flex-col gap-2">
          <p class="text-sm leading-6 text-ink-2">
            The component holds no chat of its own. Give each session its own
            <code class={CODE_INLINE_CLASS}>{"{#key}"}</code>, so a draft or a half-filled form is not carried into the
            next one.
          </p>
          <CodeBlock code={CHAT_WIRING_SVELTE} title="AgentChat.svelte" language="svelte" copy />
        </div>
      </div>
    </Panel>
  </div>
</Section>
