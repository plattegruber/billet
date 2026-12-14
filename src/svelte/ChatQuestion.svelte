<script lang="ts">
  // One question on its own, outside a transcript: the card while it is open, one line once it has ended. A form's
  // mistakes are kept here and shown under its fields. In a transcript, ChatThread draws the questions itself.
  import { untrack } from "svelte";
  import type { ChatAnswer } from "../core/chat/chat-model";
  import { chatQuestion, type ChatQuestionProps } from "../core/chat/chat-question";
  import { attachChat, questionErrors, withErrors, withoutError, type ChatErrors } from "../core/chat/chat-thread";
  import View from "./View.svelte";

  interface Props extends Omit<ChatQuestionProps, "idPrefix" | "errors"> {
    /** The reader answered. Hand it to the store (`chat.answer(id, answer)`); the card changes when `question` does. */
    onAnswer: (questionId: string, answer: ChatAnswer) => void;
    /** Opens a question's page for the reader, in place of a new window. Throw or reject: not opened. */
    onOpen?: (href: string) => void | Promise<void>;
  }
  let { question, onAnswer, onOpen, ...props }: Props = $props();
  const id = $props.id();
  let errors = $state.raw<ChatErrors>({});
  let el: HTMLDivElement;
  // The controller reads the props when something happens, so a new question or handler does not attach it again:
  // attaching again would make a card that is already there deaf for a moment.
  $effect(() =>
    untrack(() =>
      attachChat(el, {
        items: () => [question],
        onAnswer: (questionId, answer) => onAnswer(questionId, answer),
        onInvalid: (questionId, messages) => void (errors = withErrors(errors, questionId, messages)),
        onEdit: (questionId, fieldKey) => void (errors = withoutError(errors, questionId, fieldKey)),
        get onOpen() {
          return onOpen;
        },
      }),
    ),
  );
</script>

<div bind:this={el} class="contents">
  <View node={chatQuestion({ ...props, question, idPrefix: id, errors: questionErrors(errors, question.id) })} />
</div>
