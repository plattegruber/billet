<script lang="ts">
  import type { AcpChat, AcpChatLink } from "@/core";
  import { Chat, chatState } from "@/svelte";

  // `chat` and `link` are what `agentSession()` gave: one store for each session
  let { chat, link }: { chat: AcpChat; link: AcpChatLink } = $props();
  const live = $derived(chatState(chat));
</script>

<div class="h-[40rem]">
  {#key chat}
    <Chat
      state={live.current}
      label="Chat with the build agent"
      onSubmit={link.send}
      onStop={link.stop}
      onAnswer={chat.answer}
      onOptionChange={link.setOption}
    />
  {/key}
</div>
