/**
 * Samples for both docs pages: a decision put to the reader (a choice card), the commands of the plain chat's
 * composer, and a segmented control with more views than cells.
 */
import { decisionQuestion, type ChatQuestion, type SegmentedOption, type SlashCommand } from "@/core";

export const DECISION_TEXT = {
  lede: "A question put to the reader outside a chat: what to decide, a few lines of context, the options as full-width rows with what each leads to, one marked as recommended, and an answer in words. The same card a chat draws for an agent's question.",
  panel: "Decision · a choice card",
  said: "Answer it: what comes back is shown here.",
  again: "Ask again",
};

/** The decision the docs put to the reader. */
export function decisionSample(): ChatQuestion {
  return decisionQuestion({
    id: "drop-deliveries",
    title: "Drop five deliveries to a gone endpoint?",
    detail:
      "The webhook for acme-staging has answered 410 Gone since Monday. Five deliveries are queued for it and are retried every ten minutes.",
    options: [
      {
        id: "drop",
        label: "Drop the five deliveries",
        detail: "They are deleted and not retried. The endpoint stays registered.",
        recommended: true,
      },
      {
        id: "pause",
        label: "Pause the endpoint",
        detail: "The five wait until someone turns it back on; new deliveries queue behind them.",
      },
      {
        id: "retry",
        label: "Keep retrying",
        detail: "Retries go on for up to 72 hours, then each delivery fails on its own.",
      },
    ],
    other: { label: "Something else", placeholder: "Tell the agent what to do" },
  });
}

/** The plain chat's commands: typing "/" in its composer lists them. */
export const CHAT_COMMANDS: SlashCommand[] = [
  { id: "retry", label: "retry", detail: "Send the last message again" },
  { id: "plan", label: "plan", detail: "Ask for a plan before any change" },
  { id: "stop", label: "stop", detail: "Ask the agent to stop after this step" },
];

/** `Segmented` with `max`: six views, three cells and "More". The counts are tabular, so a tick keeps the widths. */
export const QUEUE_VIEWS: SegmentedOption[] = [
  { value: "needs", label: "Needs you", count: "25" },
  { value: "running", label: "Running", count: "3" },
  { value: "queued", label: "Queued", count: "12" },
  { value: "done", label: "Done" },
  { value: "failed", label: "Failed", count: "2" },
  { value: "archive", label: "Archive" },
];
export const QUEUE_DEFAULT = "needs";
export const QUEUE_MAX = 3;
