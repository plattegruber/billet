<script lang="ts">
  // The agent's plan as one closed row that opens to the whole list. Nothing is rendered for a plan with no entries.
  import { chatPlan, type ChatPlanProps } from "../core/chat/chat-plan";
  import View from "./View.svelte";

  let props: ChatPlanProps = $props();
</script>

<View node={chatPlan(props) ?? []} />
