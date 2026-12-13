// Type conformance with the ACP SDK, both ways, checked by `npm run typecheck`: (a) every SDK type the edge accepts is
// assignable to the edge's own input type, and (b) everything the edge produces is assignable to the SDK's type. The
// edge never imports the SDK, so this file is where a change in the protocol's types is noticed.
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  PROTOCOL_VERSION,
  RequestError,
  client,
  type AvailableCommand,
  type CancelNotification,
  type ClientCapabilities,
  type ClientContext,
  type ClientNotificationHandlersByMethod,
  type ClientRequestHandlersByMethod,
  type CompleteElicitationNotification,
  type ContentBlock,
  type ContentChunk,
  type CreateElicitationRequest,
  type CreateElicitationResponse,
  type InitializeRequest,
  type InitializeResponse,
  type JsonRpcId,
  type LoadSessionResponse,
  type NewSessionResponse,
  type PermissionOption,
  type PlanEntry,
  type PromptCapabilities,
  type PromptRequest,
  type PromptResponse,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type ResumeSessionResponse,
  type SessionConfigOption,
  type SessionMode,
  type SessionModeState,
  type SessionNotification,
  type SessionUpdate,
  type SetSessionConfigOptionRequest,
  type SetSessionModeRequest,
  type ToolCall,
  type ToolCallContent,
  type ToolCallLocation,
  type ToolCallUpdate,
} from "@agentclientprotocol/sdk";
import {
  acpAnswer,
  acpClientCapabilities,
  acpElicitation,
  acpEnd,
  acpOptions,
  acpPermission,
  acpPrompt,
  acpSession,
  acpSetOption,
  acpToolPatch,
  acpUpdate,
  type AcpClientCapabilities,
  type AcpCommand,
  type AcpConfigOption,
  type AcpContentBlock,
  type AcpContentChunk,
  type AcpElicitationAccept,
  type AcpElicitationCancel,
  type AcpElicitationComplete,
  type AcpElicitationDecline,
  type AcpElicitationRequest,
  type AcpElicitationResponse,
  type AcpInitialize,
  type AcpOptionRequest,
  type AcpPermissionOption,
  type AcpPermissionRequest,
  type AcpPermissionResponse,
  type AcpPlanEntry,
  type AcpPromptBlock,
  type AcpPromptCapabilities,
  type AcpPromptResponse,
  type AcpSessionMode,
  type AcpSessionModeState,
  type AcpSessionNotification,
  type AcpSessionStart,
  type AcpSessionUpdate,
  type AcpSetModeRequest,
  type AcpSetSelectRequest,
  type AcpSetToggleRequest,
  type AcpToolCallContent,
  type AcpToolCallLocation,
  type AcpToolCallUpdate,
} from "../src/core/chat/acp";
import {
  connectAcpChat,
  createAcpChat,
  type AcpChat,
  type AcpChatOptions,
  type AcpContext,
  type AcpPort,
  type AcpSend,
  type AcpSession,
} from "../src/core/chat/acp-chat";
import { createChatState } from "../src/core/chat/chat-model";
import type { ChatAbortSignal } from "../src/core/chat/chat-store";

/** Compiles only when a `From` can be used where a `To` is expected. */
type Fits<From, To> = [From] extends [To] ? true : false;
/** The check itself: `fits<Fits<A, B>>()` is a type error unless A is assignable to B. */
const fits = <_Proof extends true>(): void => undefined;

describe("ACP types: what the SDK sends is accepted", () => {
  it("session/update and everything inside it", () => {
    fits<Fits<SessionNotification, AcpSessionNotification>>();
    fits<Fits<SessionUpdate, AcpSessionUpdate>>();
    fits<Fits<ContentChunk, AcpContentChunk>>();
    fits<Fits<ContentBlock, AcpContentBlock>>();
    fits<Fits<ToolCall, AcpToolCallUpdate>>();
    fits<Fits<ToolCallUpdate, AcpToolCallUpdate>>();
    fits<Fits<ToolCallContent, AcpToolCallContent>>();
    fits<Fits<ToolCallLocation, AcpToolCallLocation>>();
    fits<Fits<PlanEntry, AcpPlanEntry>>();
    fits<Fits<AvailableCommand, AcpCommand>>();
    fits<Fits<SessionConfigOption, AcpConfigOption>>();
    fits<Fits<SessionMode, AcpSessionMode>>();
    fits<Fits<SessionModeState, AcpSessionModeState>>();
    expectTypeOf<SessionNotification>().toExtend<AcpSessionNotification>();
    expectTypeOf(acpUpdate).parameter(1).toEqualTypeOf<AcpSessionNotification>();
    // the check is real: something that is not an update is refused
    // @ts-expect-error a string is not a notification
    fits<Fits<string, AcpSessionNotification>>();
    // @ts-expect-error a tool call needs its id
    fits<Fits<{ title: string }, AcpToolCallUpdate>>();
  });

  it("requests, responses of session methods, and initialize", () => {
    fits<Fits<RequestPermissionRequest, AcpPermissionRequest>>();
    fits<Fits<PermissionOption, AcpPermissionOption>>();
    fits<Fits<CreateElicitationRequest, AcpElicitationRequest>>();
    fits<Fits<CompleteElicitationNotification, AcpElicitationComplete>>();
    fits<Fits<PromptResponse, AcpPromptResponse>>();
    fits<Fits<NewSessionResponse, AcpSessionStart>>();
    fits<Fits<NewSessionResponse, AcpSession>>();
    fits<Fits<LoadSessionResponse, AcpSessionStart>>();
    fits<Fits<ResumeSessionResponse, AcpSessionStart>>();
    fits<Fits<LoadSessionResponse & { sessionId: string }, AcpSession>>();
    fits<Fits<InitializeResponse, AcpInitialize>>();
    fits<Fits<PromptCapabilities, AcpPromptCapabilities>>();
    expectTypeOf<RequestPermissionRequest>().toExtend<AcpPermissionRequest>();
    expectTypeOf<CreateElicitationRequest>().toExtend<AcpElicitationRequest>();
    expectTypeOf<InitializeResponse>().toExtend<AcpInitialize>();
    // @ts-expect-error a session/load response has no id: `start` needs one beside it
    fits<Fits<LoadSessionResponse, AcpSession>>();
  });

  it("the functions take the SDK's values as they are", () => {
    const state = createChatState();
    const notification: SessionNotification = {
      sessionId: "s",
      update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hi" } },
    };
    const permission: RequestPermissionRequest = {
      sessionId: "s",
      toolCall: { toolCallId: "t", title: "Run" },
      options: [{ optionId: "allow", name: "Allow", kind: "allow_once" }],
    };
    const elicitation: CreateElicitationRequest = {
      mode: "form",
      sessionId: "s",
      message: "Name?",
      requestedSchema: { type: "object", properties: { name: { type: "string" } } },
    };
    const session: NewSessionResponse = { sessionId: "s", modes: { currentModeId: "a", availableModes: [] } };
    const init: InitializeResponse = { protocolVersion: PROTOCOL_VERSION, agentInfo: { name: "a", version: "1" } };
    const result: PromptResponse = { stopReason: "end_turn" };
    const tool: ToolCallUpdate = { toolCallId: "t", status: "in_progress" };
    expect(acpUpdate(state, notification).items).toHaveLength(1);
    expect(acpPermission(state, permission).question.ask.type).toBe("options");
    expect(acpElicitation(state, elicitation).ask.type).toBe("form");
    expect(acpSession(state, session, init).agent).toEqual({ name: "a" });
    expect(acpOptions(session.configOptions, session.modes)).toHaveLength(1);
    expect(acpEnd(result)).toEqual({ kind: "stop", reason: "end_turn" });
    expect(acpToolPatch(state, tool)).toEqual({ toolCallId: "t", status: "running" });
  });
});

describe("ACP types: what the edge produces is what the SDK takes", () => {
  it("answers, capabilities, prompt blocks and option requests", () => {
    fits<Fits<AcpPermissionResponse, RequestPermissionResponse>>();
    fits<Fits<AcpElicitationResponse, CreateElicitationResponse>>();
    fits<Fits<AcpElicitationAccept, CreateElicitationResponse>>();
    fits<Fits<AcpElicitationDecline, CreateElicitationResponse>>();
    fits<Fits<AcpElicitationCancel, CreateElicitationResponse>>();
    fits<Fits<AcpClientCapabilities, ClientCapabilities>>();
    fits<Fits<AcpClientCapabilities, NonNullable<InitializeRequest["clientCapabilities"]>>>();
    fits<Fits<AcpPromptBlock, ContentBlock>>();
    fits<Fits<AcpPromptBlock[], PromptRequest["prompt"]>>();
    fits<Fits<AcpSetModeRequest["params"], SetSessionModeRequest>>();
    fits<Fits<AcpSetSelectRequest["params"], SetSessionConfigOptionRequest>>();
    fits<Fits<AcpSetToggleRequest["params"], SetSessionConfigOptionRequest>>();
    fits<Fits<{ sessionId: string }, CancelNotification>>();
    expectTypeOf<AcpPermissionResponse>().toExtend<RequestPermissionResponse>();
    expectTypeOf<AcpElicitationResponse>().toExtend<CreateElicitationResponse>();
    expectTypeOf(acpClientCapabilities()).toExtend<ClientCapabilities>();
    expectTypeOf(acpPrompt("hi")).toExtend<ContentBlock[]>();
    expectTypeOf(acpAnswer).returns.toEqualTypeOf<AcpPermissionResponse | AcpElicitationResponse | null>();
    expectTypeOf(acpSetOption).returns.toEqualTypeOf<AcpOptionRequest | null>();
    // the outputs are exact: a response the protocol does not have is refused
    // @ts-expect-error "approved" is not an outcome
    fits<Fits<{ outcome: { outcome: "approved" } }, RequestPermissionResponse>>();
    // @ts-expect-error a response needs its action (the SDK's own type is open: any string is one)
    fits<Fits<{ decision: "accept" }, CreateElicitationResponse>>();
    // ours is not open: only the three actions the protocol defines are ever produced
    expectTypeOf<AcpElicitationResponse["action"]>().toEqualTypeOf<"accept" | "decline" | "cancel">();

    const request: InitializeRequest = {
      protocolVersion: PROTOCOL_VERSION,
      clientCapabilities: acpClientCapabilities(),
    };
    const prompt: PromptRequest = { sessionId: "s", prompt: acpPrompt("hi", [{ type: "file", name: "/a.ts" }]) };
    expect(request.clientCapabilities).toEqual({ elicitation: { form: {}, url: {} }, session: { notices: {} } });
    expect(prompt.prompt.map((block) => block.type)).toEqual(["text", "resource_link"]);
  });
});

describe("ACP types: the store plugs into the SDK", () => {
  it("its handlers are the SDK's handlers", () => {
    fits<Fits<AcpChat["sessionUpdate"], ClientNotificationHandlersByMethod["session/update"]>>();
    fits<Fits<AcpChat["elicitationComplete"], ClientNotificationHandlersByMethod["elicitation/complete"]>>();
    fits<Fits<AcpChat["requestPermission"], ClientRequestHandlersByMethod["session/request_permission"]>>();
    fits<Fits<AcpChat["elicit"], ClientRequestHandlersByMethod["elicitation/create"]>>();
    fits<Fits<Parameters<ClientRequestHandlersByMethod["elicitation/create"]>[0], AcpContext<AcpElicitationRequest>>>();
    fits<Fits<AbortSignal, ChatAbortSignal>>();
    fits<Fits<Exclude<JsonRpcId, null>, Parameters<AcpChat["withdrawRequest"]>[0]>>();
    fits<Fits<ClientContext, AcpPort>>();
    fits<Fits<(code: number, message: string) => RequestError, NonNullable<AcpChatOptions["requestError"]>>>();
    fits<Fits<(blocks: PromptRequest["prompt"]) => Promise<PromptResponse>, AcpSend>>();
    // what `prompt` calls: the SDK's own typed request
    const send = (agent: ClientContext, sessionId: string): AcpSend => {
      return (prompt) => agent.request("session/prompt", { sessionId, prompt });
    };
    expectTypeOf(send).returns.toEqualTypeOf<AcpSend>();
    // @ts-expect-error a handler of another method does not fit
    fits<Fits<AcpChat["elicit"], ClientRequestHandlersByMethod["session/request_permission"]>>();

    // The SDK's typed `request` and what the edge hands it. TypeScript picks an overload by first asking whether the
    // argument is a subtype of the parameter, and there an optional member of the SDK's type must be present unless
    // the argument is written as a literal. The edge's types have only the members the edge sets, so a value built
    // by `acpClientCapabilities()` or `acpPrompt()` that is not annotated lands on the untyped overload.
    const requests = async (agent: ClientContext) => {
      const clientCapabilities: ClientCapabilities = acpClientCapabilities();
      const annotated = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities });
      expectTypeOf(annotated).toEqualTypeOf<InitializeResponse>();
      const named = await agent.request<InitializeResponse>("initialize", {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: acpClientCapabilities(),
      });
      expectTypeOf(named).toEqualTypeOf<InitializeResponse>();
      const bare = await agent.request("initialize", {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: acpClientCapabilities(),
      });
      // if this stops being unknown, the SDK has changed and the advice to annotate or name the response can go
      expectTypeOf(bare).toBeUnknown();
      const blocks: PromptRequest["prompt"] = acpPrompt("hi");
      expectTypeOf(
        await agent.request("session/prompt", { sessionId: "s", prompt: blocks }),
      ).toEqualTypeOf<PromptResponse>();
    };
    expect(typeof requests).toBe("function");

    const chat = createAcpChat({ requestError: (code, message) => new RequestError(code, message) });
    const app = client({ name: "types" })
      .onNotification("session/update", chat.sessionUpdate)
      .onRequest("session/request_permission", chat.requestPermission)
      .onRequest("elicitation/create", chat.elicit)
      .onNotification("elicitation/complete", chat.elicitationComplete);
    expect(typeof app.connect).toBe("function");
    const link = (agent: ClientContext) => connectAcpChat(chat, agent);
    expect(typeof link).toBe("function");
  });
});
