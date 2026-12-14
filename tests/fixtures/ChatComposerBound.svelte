<script lang="ts">
  // A composer whose text its parent holds with `bind:value`, the Svelte way to control it, and whose text area it
  // takes with `bind:element`.
  import { untrack, type ComponentProps } from "svelte";
  import ChatComposer from "../../src/svelte/ChatComposer.svelte";
  let { text, ...props }: Omit<ComponentProps<typeof ChatComposer>, "value"> & { text: string } = $props();
  let value = $state(untrack(() => text));
  let element = $state<HTMLTextAreaElement>();
  export const get = () => value;
  /** The text area the composer handed up through `bind:element`. */
  export const box = () => element;
  /** Sets the text from outside, as an app that restores a draft would. Follow with `flushSync()`. */
  export const set = (next: string) => void (value = next);
</script>

<ChatComposer {...props} bind:value bind:element />
