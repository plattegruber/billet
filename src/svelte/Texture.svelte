<script lang="ts">
  import { type Tone } from "../core/status";
  import { textureClass, type TextureKind } from "../core/ui/texture";

  let { kind, tone, class: className }: { kind: TextureKind; tone?: Tone; class?: string } = $props();
</script>

<div aria-hidden="true" class={textureClass(kind, tone, className)}></div>
