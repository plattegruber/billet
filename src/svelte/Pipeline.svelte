<script lang="ts">
  import { pipeline, type PipelineProps } from "../core/ui/pipeline";
  import View from "./View.svelte";

  let props: PipelineProps = $props();
</script>

<View node={pipeline(props)} />
