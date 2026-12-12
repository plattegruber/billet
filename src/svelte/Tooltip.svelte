<script lang="ts">
  // Hover/focus hint. Wrap a focusable trigger (a Button, a link); the hint is linked to it with aria-describedby.
  import type { Snippet } from "svelte";
  import { cn } from "../core/cn";
  import { TOOLTIP_CLASS } from "../core/ui/tooltip";

  let {
    content,
    delay = 300,
    class: className,
    children,
  }: { content: string; delay?: number; class?: string; children?: Snippet } = $props();
  const id = $props.id();
  let open = $state(false);
  let host: HTMLSpanElement;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = (wait: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => (open = true), wait);
  };
  const hide = () => {
    clearTimeout(timer);
    open = false;
  };
  $effect(() => {
    host.querySelector<HTMLElement>("button, a, input, [tabindex]")?.setAttribute("aria-describedby", id);
    return () => clearTimeout(timer);
  });
</script>

<span
  bind:this={host}
  role="presentation"
  class="relative inline-flex"
  onpointerenter={() => show(delay)}
  onpointerleave={hide}
  onfocusin={() => show(0)}
  onfocusout={hide}
  onkeydown={(e) => e.key === "Escape" && hide()}
>
  {@render children?.()}
  <span
    {id}
    role="tooltip"
    class={cn(
      TOOLTIP_CLASS,
      "pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 w-max -translate-x-1/2",
      open ? "animate-enter" : "hidden",
      className,
    )}
  >
    {content}
  </span>
</span>
