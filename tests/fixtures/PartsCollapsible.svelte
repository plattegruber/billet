<script lang="ts">
  import Collapsible from "../../src/svelte/Collapsible.svelte";
  let {
    body = true,
    detail,
    onAct,
    ...rest
  }: {
    body?: boolean;
    detail?: string;
    onAct?: () => void;
    open?: boolean;
    defaultOpen?: boolean;
    level?: 2 | 3 | 4 | 5;
    onOpenChange?: (open: boolean) => void;
    id?: string;
    class?: string;
  } = $props();
</script>

{#snippet actions()}<button type="button" onclick={onAct}>Chat about this</button>{/snippet}
{#snippet content()}<p>Steps</p>{/snippet}
<Collapsible {...rest} title="Split the dispatcher" {actions} {detail} children={body ? content : undefined} />
