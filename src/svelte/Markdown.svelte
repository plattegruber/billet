<script lang="ts">
  import { markdown, type MarkdownProps } from "../core/ui/markdown";
  import View from "./View.svelte";

  let props: MarkdownProps = $props();
</script>

<View node={markdown(props)} />
