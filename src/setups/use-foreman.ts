import { useEffect, useRef } from "react";
import { createChat, openQuestions, type ChatStore } from "@/core";
import { createRunner, type Runner, type Script } from "./engine";
import { useChat } from "./transcript";

interface Session {
  store: ChatStore;
  runner: Runner;
  /** The page currently showing this session; effects go to it. */
  effect: { current?: (name: string, arg: unknown) => void };
}
// One conversation per setup for the life of the page, so going back to the gallery and in again keeps it.
const sessions = new Map<string, Session>();

function session(id: string, script: Script): Session {
  let s = sessions.get(id);
  if (!s) {
    const store = createChat();
    const effect: Session["effect"] = {};
    const runner = createRunner(store, script, { onEffect: (n, a) => effect.current?.(n, a) });
    s = { store, runner, effect };
    sessions.set(id, s);
    void runner.replay();
  }
  return s;
}

/**
 * The setup's chat store and the scripted foreman that drives it, with the script's history already played.
 * `busy` means the foreman is working; while it only waits on the reader's answer it is `waiting` instead, and the
 * reader can still type.
 */
export function useForeman(id: string, script: Script, onEffect?: (name: string, arg: unknown) => void) {
  const s = session(id, script);
  const latest = useRef(onEffect);
  latest.current = onEffect;
  useEffect(() => {
    s.effect.current = (n, a) => latest.current?.(n, a);
    return () => {
      s.effect.current = undefined;
    };
  }, [s]);
  const state = useChat(s.store);
  const waiting = openQuestions(state).length;
  return { store: s.store, runner: s.runner, state, busy: state.turn === "running" && !waiting, waiting };
}
