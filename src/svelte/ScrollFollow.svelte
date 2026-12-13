<script lang="ts">
  // A scroll container that stays at its end while the reader is there: a transcript, a feed. Give it a height, or
  // put it in an AppFrame with scroll={false}. Pass the element (bind:element) to scrollToEnd to bring the reader back.
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { attachFollow, followClass, type FollowOptions } from "../core/ui/follow";

  interface Props extends FollowOptions, Omit<HTMLAttributes<HTMLDivElement>, "class"> {
    /** Names the region for assistive technology. */
    label?: string;
    /** The scroll container itself (bindable). */
    element?: HTMLDivElement;
    class?: string;
    children?: Snippet;
  }
  let {
    label,
    onPinnedChange,
    threshold,
    element = $bindable(),
    class: className,
    children,
    ...rest
  }: Props = $props();
  $effect(() => attachFollow(element!, { threshold, onPinnedChange: (pinned) => onPinnedChange?.(pinned) }));
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  role={label ? "region" : undefined}
  aria-label={label}
  tabindex="0"
  {...rest}
  bind:this={element}
  class={followClass(className)}
>
  {@render children?.()}
</div>
