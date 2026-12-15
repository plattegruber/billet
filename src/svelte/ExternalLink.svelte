<script lang="ts">
  // A link that leaves the page, with the `external` icon: a native <a target="_blank" rel="noreferrer">, its target
  // checked by safeHref. With no children it shows the address. A target safeHref refuses is shown as text.
  import type { Snippet } from "svelte";
  import type { HTMLAnchorAttributes } from "svelte/elements";
  import { EXTERNAL_LINK, externalLinkParts, isPlainClick, type ExternalLinkOptions } from "../core/ui/external-link";
  import { icon } from "../core/ui/icon";
  import View from "./View.svelte";

  interface Props extends ExternalLinkOptions, Omit<HTMLAnchorAttributes, "class" | "href"> {
    /**
     * Opens the link in the app's own way (Electron's shell.openExternal, Tauri's opener) instead of the browser:
     * called with the checked target on an ordinary click. It stays a link, so a middle click or a new-tab click
     * and assistive technology still treat it as one.
     */
    onOpen?: (href: string) => void;
    children?: Snippet;
  }
  let { href, schemes, onOpen, class: className, children, onclick, ...rest }: Props = $props();
  const parts = $derived(externalLinkParts({ href, schemes }, onOpen !== undefined));
</script>

{#snippet text()}{#if children}{@render children()}{:else}{parts.text}{/if}{/snippet}

{#if parts.href === null}
  <span data-part="refused" class={EXTERNAL_LINK.refused(className)}>{@render text()}</span>
{:else}
  <a
    target="_blank"
    rel="noreferrer"
    {...rest}
    href={parts.href}
    class={EXTERNAL_LINK.root(className)}
    onclick={(e) => {
      onclick?.(e);
      if (!onOpen || !isPlainClick(e) || parts.href === null) return;
      e.preventDefault();
      onOpen(parts.href);
    }}
  >
    <span data-part="text" class={EXTERNAL_LINK.text}>{@render text()}</span>
    <View node={icon({ name: "external", class: EXTERNAL_LINK.icon })} />
    <!-- a space first: the hint is read after the text as its own words -->
    <span class={EXTERNAL_LINK.hint}>{" "}{parts.hint}</span>
  </a>
{/if}
