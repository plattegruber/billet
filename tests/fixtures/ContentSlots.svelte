<script lang="ts">
  import type { Status } from "../../src/core/status";
  import Callout from "../../src/svelte/Callout.svelte";
  import EmptyState from "../../src/svelte/EmptyState.svelte";
  let {
    status = "failed",
    actions = true,
    onRetry,
  }: { status?: Status; actions?: boolean; onRetry?: () => void } = $props();
</script>

{#if actions}
  <Callout {status} title="Push rejected" detail="The branch is protected." id="c1">
    <button type="button" onclick={onRetry}>Retry</button>
  </Callout>
  <EmptyState title="No runs yet" detail="Start one." id="e1">
    <button type="button">New run</button>
  </EmptyState>
{:else}
  <Callout {status} title="Push rejected" id="c1" />
  <EmptyState title="No runs yet" id="e1" />
{/if}
