import { createSubscriber } from "svelte/reactivity";
import { chatFrames, type ChatSource } from "../core/chat/chat";
import type { ChatState } from "../core/chat/chat-model";

/** What `chatState` returns: read `current` in a template, a `$derived` or an `$effect`, and it is followed. */
export interface ChatStateBinding<T = ChatState> {
  /** The store's state, as of the last animation frame. */
  readonly current: T;
}

/**
 * The state of a chat store, for rendering: `const chat = chatState(store)`, then `<Chat state={chat.current} … />`.
 * Any object with `get` and `subscribe` will do (`createChat()`, `createAcpChat()`, your own). However fast the
 * store changes, what reads `current` runs at most once per animation frame (see the core's `chatFrames`), and
 * always ends on the store's last state. The store is listened to only while something reads `current`. For a store
 * that can be replaced (a prop), make the binding follow it: `const chat = $derived(chatState(store))`.
 */
export function chatState<T = ChatState>(store: ChatSource<T>): ChatStateBinding<T> {
  const frames = chatFrames(store);
  const subscribe = createSubscriber((update) => frames.subscribe(update));
  return {
    get current() {
      subscribe();
      return frames.get();
    },
  };
}
