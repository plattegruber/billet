<script lang="ts">
  import { agentCard, type AgentCardProps } from "@/core";
  import View from "./View.svelte";

  let props: AgentCardProps = $props();
</script>

<View node={agentCard(props)} />
