<script lang="ts">
  // A chat whose parent passes each prop on its own, as an app does: the draft either bound (`bind:draft`) or passed
  // with `onDraftChange`. A parent that renders again with a new state passes the same draft, which is not news.
  import { untrack, type ComponentProps } from "svelte";
  import type { ChatState } from "../../src/core/chat/chat-model";
  import Chat from "../../src/svelte/Chat.svelte";
  type Props = Omit<ComponentProps<typeof Chat>, "state" | "draft"> & {
    state: ChatState;
    draft?: string;
    /** Bind the draft (`bind:draft`) instead of passing it. */
    bound?: boolean;
  };
  let { state: first, draft: given, bound = false, ...rest }: Props = $props();
  let chat = $state.raw(untrack(() => first));
  let draft = $state(untrack(() => given));
  /** The chat renders again with another state. Follow with `flushSync()`. */
  export const setState = (next: ChatState) => void (chat = next);
  /** The app writes the draft. Follow with `flushSync()`. */
  export const setDraft = (next: string | undefined) => void (draft = next);
  /** The draft as the parent holds it now. */
  export const get = () => draft;
</script>

{#if bound}
  <Chat {...rest} state={chat} bind:draft />
{:else}
  <Chat {...rest} state={chat} {draft} />
{/if}
