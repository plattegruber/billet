<script lang="ts">
  // The transcript of a chat: `state.items` drawn in order, with its questions, links, copy buttons and "Show all"
  // working. It keeps the mistakes of each question's form and what the reader expanded, and starts over when another
  // transcript is handed to it. It does not scroll: put it in a ScrollFollow, or use Chat for the whole frame.
  import { untrack } from "svelte";
  import type { ChatAnswer } from "../core/chat/chat-model";
  import {
    attachChat,
    chatThread,
    createThreadCache,
    heldEdited,
    heldExpanded,
    heldInvalid,
    threadHeld,
    type ChatThreadHeld,
    type ChatThreadProps,
  } from "../core/chat/chat-thread";
  import View from "./View.svelte";

  interface Props extends Omit<ChatThreadProps, "idPrefix" | "errors" | "expanded" | "cache"> {
    /** The reader answered a question. Hand it to the store (`chat.answer(id, answer)`). Leave it out only where nothing asks. */
    onAnswer?: (questionId: string, answer: ChatAnswer) => void;
    /** Opens a link or a question's page for the reader, in place of the browser. Throw or reject: not opened. */
    onOpen?: (href: string) => void | Promise<void>;
    /** Copies text for the reader, in place of the page's clipboard. Throw or reject: not copied. */
    onCopy?: (text: string) => void | Promise<void>;
    /** The composer's text area, if there is one: where focus goes after the last question is answered. */
    composer?: () => HTMLElement | null;
  }
  let { items, onAnswer, onOpen, onCopy, composer, ...props }: Props = $props();
  const id = $props.id();
  const cache = createThreadCache();
  // What is held follows the transcript: kept while it continues, started over when another stands in its place.
  // `kept` is what was held last time; `changes` counts what the reader did to it since.
  let kept: ChatThreadHeld | undefined;
  let changes = $state(0);
  const held = $derived.by(() => {
    void changes;
    return (kept = threadHeld(kept, items));
  });
  const hold = (next: ChatThreadHeld) => {
    if (next === kept) return;
    kept = next;
    changes++;
  };
  let el: HTMLDivElement;
  // The controller reads the props when something happens, so a new transcript or handler does not attach it again:
  // attaching again would make the questions that are already there deaf for a moment.
  $effect(() =>
    untrack(() =>
      attachChat(el, {
        items: () => items,
        onAnswer: (questionId, answer) => onAnswer?.(questionId, answer),
        onInvalid: (questionId, messages) => hold(heldInvalid(held, questionId, messages)),
        onEdit: (questionId, fieldKey) => hold(heldEdited(held, questionId, fieldKey)),
        onExpand: (itemId) => hold(heldExpanded(held, itemId)),
        get onOpen() {
          return onOpen;
        },
        get onCopy() {
          return onCopy;
        },
        composer: () => composer?.() ?? null,
      }),
    ),
  );
</script>

<div bind:this={el}>
  {#key held.epoch}
    <View
      node={chatThread({
        ...props,
        items,
        idPrefix: `${id}-${held.epoch}`,
        errors: held.errors,
        expanded: held.expanded,
        cache,
      })}
    />
  {/key}
</div>
