<script lang="ts">
  // A decision outside a chat: the same sample, copy and order as the React docs (src/docs/decide-section.tsx),
  // through the Svelte shell. The view's one primary button is the recommended option; "Ask again" is secondary.
  import { answeredQuestion, type ChatAnswer } from "@/core";
  import { Button, ChatQuestion, Icon, Panel } from "@/svelte";
  import { DECISION_TEXT, decisionSample } from "../docs/decide-samples";
  import Section from "./Section.svelte";

  let { code }: { code: string } = $props();

  let question = $state.raw(decisionSample());
  let said = $state<string>();
  const answer = (id: string, value: ChatAnswer) => {
    said = `onAnswer("${id}", ${JSON.stringify(value)})`;
    question = answeredQuestion(question, value);
  };
  const again = () => {
    question = decisionSample();
    said = undefined;
  };
</script>

<Section id="decision" {code} title="Decision" lede={DECISION_TEXT.lede}>
  <Panel code="DC-01" title={DECISION_TEXT.panel} actions={question.outcome !== undefined ? askAgain : undefined}>
    <div class="flex max-w-xl flex-col gap-3">
      <ChatQuestion {question} onAnswer={answer} primary />
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span class="label text-ink-3">onAnswer</span>
        <span class="num min-w-0 text-[11px] break-all text-ink-3" data-decision-said>
          {said ?? DECISION_TEXT.said}
        </span>
      </div>
    </div>
  </Panel>
</Section>

{#snippet askAgain()}
  <Button size="sm" onclick={again}><Icon name="refresh" />{DECISION_TEXT.again}</Button>
{/snippet}
