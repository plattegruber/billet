<script lang="ts">
  import { textureClass, type TextureKind, type Tone } from "@/core";

  let { kind, tone, class: className }: { kind: TextureKind; tone?: Tone; class?: string } = $props();
</script>

<div aria-hidden="true" class={textureClass(kind, tone, className)}></div>
