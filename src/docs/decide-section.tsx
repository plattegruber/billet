import { useState } from "react";
import { answeredQuestion, type ChatAnswer } from "@/core";
import { Button, ChatQuestion, Icon, Panel } from "@/react";
import { DECISION_TEXT, decisionSample } from "./decide-samples";
import { Caption, Section } from "./parts";

/**
 * A decision outside a chat: `decisionQuestion` makes the question, `ChatQuestion` draws it with the view's one
 * primary button on the recommended option, and `answeredQuestion` settles it. "Ask again" is secondary.
 */
export function DecideSection() {
  const [question, setQuestion] = useState(decisionSample);
  const [said, setSaid] = useState<string>();
  const answer = (id: string, value: ChatAnswer) => {
    setSaid(`onAnswer("${id}", ${JSON.stringify(value)})`);
    setQuestion((now) => answeredQuestion(now, value));
  };
  return (
    <Section id="decision" code="06.2" title="Decision" lede={DECISION_TEXT.lede}>
      <Panel
        code="DC-01"
        title={DECISION_TEXT.panel}
        actions={
          question.outcome !== undefined && (
            <Button
              size="sm"
              onClick={() => {
                setQuestion(decisionSample());
                setSaid(undefined);
              }}
            >
              <Icon name="refresh" />
              {DECISION_TEXT.again}
            </Button>
          )
        }
      >
        <div className="flex max-w-xl flex-col gap-3">
          <ChatQuestion question={question} onAnswer={answer} primary />
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Caption>onAnswer</Caption>
            <span className="num min-w-0 text-[11px] break-all text-ink-3" data-decision-said>
              {said ?? DECISION_TEXT.said}
            </span>
          </div>
        </div>
      </Panel>
    </Section>
  );
}
