// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PROTOCOL_VERSION, type ClientContext, type InitializeResponse, type ClientCapabilities } from "@agentclientprotocol/sdk";

type Empty = Record<string, never>;
interface A { elicitation: { form: Empty; url?: Empty }; session: { notices: Empty } }
interface B { elicitation: { form: {}; url?: {} }; session: { notices: {} } }
interface C { elicitation: { form: Record<string, unknown>; url?: Record<string, unknown> }; session: { notices: Record<string, unknown> } }
interface D { elicitation: { form: Empty; url?: Empty } }
interface E { session: { notices: Empty } }
interface F { elicitation: { form: Empty; url: Empty }; session: { notices: Empty } }
interface G { elicitation: { form: { _meta?: null }; url?: { _meta?: null } }; session: { notices: { [key: string]: unknown } } }
declare const a: A; declare const b: B; declare const c: C; declare const d: D; declare const e: E; declare const f0: F; declare const g: G;

describe("probe: typed overload", () => {
  it("compiles", () => {
    const f = async (agent: ClientContext) => {
      const xa = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: a }); const ra: InitializeResponse = xa;
      const xb = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: b }); const rb: InitializeResponse = xb;
      const xc = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: c }); const rc: InitializeResponse = xc;
      const xd = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: d }); const rd: InitializeResponse = xd;
      const xe = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: e }); const re: InitializeResponse = xe;
      const xf = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: f0 }); const rf: InitializeResponse = xf;
      const xg = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: g }); const rg: InitializeResponse = xg;
      const caps: ClientCapabilities = a;
      const xh = await agent.request("initialize", { protocolVersion: PROTOCOL_VERSION, clientCapabilities: caps }); const rh: InitializeResponse = xh;
      return [ra, rb, rc, rd, re, rf, rg, rh];
    };
    expect(typeof f).toBe("function");
  });
});
