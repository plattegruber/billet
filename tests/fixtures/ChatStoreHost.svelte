<script lang="ts">
  // A whole chat read from a store with `chatState`, the way a page wires it. The store can be replaced, and the
  // host counts how often what it reads from the store changed.
  import { untrack } from "svelte";
  import type { ChatSource } from "../../src/core/chat/chat";
  import type { ChatAnswer, ChatState } from "../../src/core/chat/chat-model";
  import Chat from "../../src/svelte/Chat.svelte";
  import { chatState } from "../../src/svelte/chat-state";

  interface Handlers {
    onSubmit: (text: string) => unknown;
    onStop: () => void;
    onAnswer: (questionId: string, answer: ChatAnswer) => void;
    onOptionChange?: (optionId: string, value: string) => void;
    onOpen?: (href: string) => void | Promise<void>;
    onCopy?: (text: string) => void | Promise<void>;
  }
  let { initial, label, onRead }: { initial: ChatSource<ChatState> & Handlers; label: string; onRead: () => void } =
    $props();
  let store = $state.raw(untrack(() => initial));
  /** Puts another store in this one's place. Follow with `flushSync()`. */
  export function swap(next: ChatSource<ChatState> & Handlers) {
    store = next;
  }
  const chat = $derived(chatState(store));
  $effect(() => {
    void chat.current;
    onRead();
  });
</script>

<div class="h-96">
  <Chat
    state={chat.current}
    {label}
    onSubmit={(text) => store.onSubmit(text)}
    onStop={() => store.onStop()}
    onAnswer={(id, answer) => store.onAnswer(id, answer)}
    onOptionChange={store.onOptionChange}
    onOpen={store.onOpen}
    onCopy={store.onCopy}
  />
</div>
