import type { AcpChat, AcpChatLink } from "@/core";
import { Chat, useChat } from "@/react";

/** `chat` and `link` are what `agentSession()` gave: one store for each session. */
export function AgentChat({ chat, link }: { chat: AcpChat; link: AcpChatLink }) {
  const state = useChat(chat);
  return (
    <div className="h-[40rem]">
      <Chat
        key={chat.sessionId()}
        state={state}
        label="Chat with the build agent"
        onSubmit={link.send}
        onStop={link.stop}
        onAnswer={chat.answer}
        onOptionChange={link.setOption}
      />
    </div>
  );
}
