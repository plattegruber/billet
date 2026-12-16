<script lang="ts">
  import { usageList, type UsageListProps } from "../core/ui/usage-list";
  import View from "./View.svelte";

  let props: UsageListProps = $props();
</script>

<View node={usageList(props)} />
