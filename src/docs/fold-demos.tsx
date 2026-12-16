// Demos of the groups that fold, the usage table, the copy button and panes that collapse. The Svelte docs draw the
// same samples (src/docs-svelte/Fold*.svelte).
import { useState } from "react";
import { paneToggle } from "@/core";
import { AppFrame, Button, CopyButton, ItemGroup, Pane, Panes, ScrollFollow, StatusLamp, UsageList } from "@/react";
import { COPY_SAMPLES, FOLD_TEXT, ITEM_GROUPS, USAGE_COLUMNS, USAGE_ROWS, type NeedsYouItem } from "./fold-samples";
import { PANES_CHAT, PANES_COLUMNS, PANES_PLAN, PANES_QUEUE, PANES_TEXT } from "./work-samples";

function NeedsYouRow({ item }: { item: NeedsYouItem }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2 rounded-sm border border-line bg-surface px-3 py-2">
      <StatusLamp size="sm" status={item.status} label={item.id} className="num shrink-0 text-xs" />
      <span className="min-w-0 flex-1 text-sm leading-5 text-ink">{item.title}</span>
      <span className="num shrink-0 text-xs text-ink-3">{item.age}</span>
    </div>
  );
}

/** Components: "Needs you", three groups that fold after three items. */
export function ItemGroupDemo() {
  return (
    <div className="flex flex-col gap-5">
      {ITEM_GROUPS.map((g) => (
        <ItemGroup
          key={g.title}
          level={4}
          title={g.title}
          count={g.count}
          empty={g.empty}
          items={g.items}
          itemKey={(it) => it.id}
          item={(it) => <NeedsYouRow item={it} />}
        />
      ))}
      <p className="border-t border-line pt-3 text-sm leading-6 text-ink-2">{FOLD_TEXT.groups}</p>
    </div>
  );
}

/** Components: what each agent used today. */
export function UsageListDemo() {
  return (
    <div className="flex flex-col gap-3">
      <UsageList label="Usage by agent today" columns={USAGE_COLUMNS} rows={USAGE_ROWS} />
      <p className="border-t border-line pt-3 text-sm leading-6 text-ink-2">{FOLD_TEXT.usage}</p>
    </div>
  );
}

/** Components: a command and an id to copy. */
export function CopyButtonDemo() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-0 items-center gap-2 rounded-sm border border-line bg-sunk py-1 pr-1 pl-3">
        <code className="num min-w-0 flex-1 truncate text-xs text-ink">{COPY_SAMPLES.command}</code>
        <CopyButton size="sm" text={COPY_SAMPLES.command} />
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <span className="num min-w-0 flex-1 truncate text-xs text-ink-2">{COPY_SAMPLES.id}</span>
        <CopyButton size="icon-sm" variant="ghost" label="Copy the id" text={COPY_SAMPLES.id} />
      </div>
      <p className="border-t border-line pt-3 text-sm leading-6 text-ink-2">{FOLD_TEXT.copy}</p>
    </div>
  );
}

/** Layout: the chat and queue panes collapse, and the canvas takes the room. */
export function CollapsiblePanesDemo() {
  const [hidden, setHidden] = useState(false);
  return (
    <>
      <AppFrame
        landmarks={false}
        scroll={false}
        className="h-[24rem]"
        bar={
          <>
            <span className="label min-w-0 flex-1 truncate text-ink">{PANES_TEXT.title}</span>
            <Button
              size="sm"
              variant="ghost"
              {...paneToggle({ controls: ["fold-chat", "fold-queue"], collapsed: hidden })}
              onClick={() => setHidden((h) => !h)}
            >
              {hidden ? FOLD_TEXT.show : FOLD_TEXT.hide}
            </Button>
          </>
        }
      >
        <Panes columns={PANES_COLUMNS}>
          <Pane id="fold-chat" label={FOLD_TEXT.chat} scroll={false} collapsed={hidden}>
            <ScrollFollow className="px-3.5 py-2.5">
              {PANES_CHAT.map((m, i) => (
                <p key={i} className="flex flex-col py-1 text-sm leading-5">
                  <span className="num text-[11px] text-ink-3">{m.who}</span>
                  <span className="text-ink-2">{m.text}</span>
                </p>
              ))}
            </ScrollFollow>
          </Pane>
          <Pane label={FOLD_TEXT.canvas} className="px-3.5 py-2.5">
            <ol className="flex flex-col gap-3">
              {PANES_PLAN.map((step) => (
                <li key={step.title} className="flex flex-col gap-0.5">
                  <StatusLamp status={step.status} label={step.title} />
                  <span className="pl-[18px] text-sm leading-5 text-ink-2">{step.note}</span>
                </li>
              ))}
            </ol>
          </Pane>
          <Pane id="fold-queue" label={FOLD_TEXT.queue} collapsed={hidden}>
            <ul>
              {PANES_QUEUE.map((row) => (
                <li key={row.id} className="flex flex-col gap-0.5 border-b border-line px-3.5 py-2">
                  <StatusLamp size="sm" status={row.status} label={row.id} className="num text-xs" />
                  <span className="text-sm leading-5 text-ink">{row.title}</span>
                </li>
              ))}
            </ul>
          </Pane>
        </Panes>
      </AppFrame>
      <p className="border-t border-line px-3.5 py-3 text-sm leading-6 text-ink-2">{FOLD_TEXT.panes}</p>
    </>
  );
}
