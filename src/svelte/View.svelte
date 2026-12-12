<script lang="ts">
  // Turns a core VNode (or a list of them) into DOM. Keyed, so elements and their running animations survive updates.
  import { styleToString, type VChild } from "../core/vnode";
  import Self from "./View.svelte";

  let { node, svg = false }: { node: VChild | VChild[]; svg?: boolean } = $props();
  const keyOf = (c: VChild, i: number) => (typeof c === "string" ? `t:${i}` : c.key !== undefined ? `k:${c.key}` : `i:${i}`);
</script>

{#if Array.isArray(node)}{#each node as c, i (keyOf(c, i))}<Self node={c} {svg} />{/each}{:else if typeof node === "string"}{node}{:else}{@const inSvg = svg || node.tag === "svg"}<svelte:element this={node.tag} xmlns={inSvg ? "http://www.w3.org/2000/svg" : undefined} {...node.attrs} style={styleToString(node.style) || undefined}>{#each node.children as c, i (keyOf(c, i))}<Self node={c} svg={inSvg} />{/each}</svelte:element>{/if}
