<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";
  import { type Tone } from "../core/status";
  import { textureClass, type TextureKind } from "../core/ui/texture";

  let {
    kind,
    tone,
    class: className,
    ...rest
  }: Omit<HTMLAttributes<HTMLDivElement>, "class"> & { kind: TextureKind; tone?: Tone; class?: string } = $props();
</script>

<div aria-hidden="true" {...rest} class={textureClass(kind, tone, className)}></div>
