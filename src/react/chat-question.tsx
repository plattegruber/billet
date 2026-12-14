import { useEffect, useId, useRef, useState } from "react";
import type { ChatAnswer } from "../core/chat/chat-model";
import { chatQuestion, type ChatQuestionProps as CoreChatQuestionProps } from "../core/chat/chat-question";
import { attachChat, questionErrors, withErrors, withoutError, type ChatErrors } from "../core/chat/chat-thread";
import { render, type ReactProps } from "./view";

export type ChatQuestionProps = ReactProps<Omit<CoreChatQuestionProps, "idPrefix" | "errors">> & {
  /** The reader answered. Hand it to the store (`chat.answer(id, answer)`); the card changes when `question` does. */
  onAnswer: (questionId: string, answer: ChatAnswer) => void;
  /** Opens a question's page for the reader, in place of a new window. Throw or reject: not opened. */
  onOpen?: (href: string) => void | Promise<void>;
};
/**
 * One question on its own, outside a transcript: the card while it is open, one line once it has ended. A form's
 * mistakes are kept here and shown under its fields. In a transcript, `ChatThread` draws the questions itself.
 */
export function ChatQuestion({ question, onAnswer, onOpen, className, ...p }: ChatQuestionProps) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<ChatErrors>({});
  // The controller reads these when something happens, so a new question or handler does not attach it again:
  // attaching again would make a card that is already there deaf for a moment.
  const latest = useRef({ question, onAnswer, onOpen });
  latest.current = { question, onAnswer, onOpen };
  useEffect(
    () =>
      attachChat(ref.current!, {
        items: () => [latest.current.question],
        onAnswer: (questionId, answer) => latest.current.onAnswer(questionId, answer),
        onInvalid: (questionId, messages) => setErrors((held) => withErrors(held, questionId, messages)),
        onEdit: (questionId, fieldKey) => setErrors((held) => withoutError(held, questionId, fieldKey)),
        get onOpen() {
          return latest.current.onOpen;
        },
      }),
    [],
  );
  return (
    <div ref={ref} className="contents">
      {render(
        chatQuestion({
          ...p,
          question,
          idPrefix: id,
          errors: questionErrors(errors, question.id),
          class: className,
        }),
      )}
    </div>
  );
}
