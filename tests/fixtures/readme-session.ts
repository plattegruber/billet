import { client, PROTOCOL_VERSION, type InitializeResponse, type Stream } from "@agentclientprotocol/sdk";
import { acpClientCapabilities, connectAcpChat, createAcpChat } from "@/core";

/** `stream` is your transport to the agent: a pair of web streams of parsed JSON-RPC messages. */
export async function agentSession(stream: Stream, cwd: string) {
  const chat = createAcpChat();
  const connection = client({ name: "my-app" })
    .onNotification("session/update", chat.sessionUpdate)
    .onRequest("session/request_permission", chat.requestPermission)
    .onRequest("elicitation/create", chat.elicit)
    .onNotification("elicitation/complete", chat.elicitationComplete)
    .connect(stream);
  // when the connection goes, the chat is told: open questions are withdrawn and a running turn fails
  void connection.closed.then(() => chat.close());

  const init = await connection.agent.request<InitializeResponse>("initialize", {
    protocolVersion: PROTOCOL_VERSION,
    clientCapabilities: acpClientCapabilities(),
  });
  chat.start(await connection.agent.request("session/new", { cwd, mcpServers: [] }), init);
  return { chat, link: connectAcpChat(chat, connection.agent) };
}
