import { cn } from "@/lib/cn";
import type { Status } from "@/lib/status";
import { Badge } from "./badge";
import { StatusLamp } from "./status-lamp";

export interface WorkOrder {
  /** Short reference, e.g. "WO-1042" or "#381". */
  id: string;
  title: string;
  status: Status;
  /** The station it is at, e.g. "Review". */
  stage?: string;
  /** Preformatted age or duration, e.g. "4m 12s". */
  age?: string;
  /** Who holds it. */
  assignee?: string;
}

export interface WorkOrderListProps extends Omit<React.HTMLAttributes<HTMLUListElement>, "onSelect"> {
  items: WorkOrder[];
  /** Makes rows pressable. */
  onSelect?: (id: string) => void;
  selectedId?: string;
}

/** The queue: units of work (tickets, PRs, tasks) and where each one is. */
export function WorkOrderList({ items, onSelect, selectedId, className, ...props }: WorkOrderListProps) {
  return (
    <ul {...props} className={cn("divide-y divide-line", className)}>
      {items.map((item) => {
        const selected = item.id === selectedId;
        const Row = onSelect ? "button" : "div";
        return (
          <li key={item.id} className="animate-enter">
            <Row
              {...(onSelect ? { type: "button" as const, onClick: () => onSelect(item.id), "aria-pressed": selected } : {})}
              className={cn(
                "group relative flex w-full items-center gap-3 px-3.5 py-2 text-left outline-none",
                onSelect && "cursor-default hover:bg-paper focus-visible:focus-ring",
                selected && "bg-paper",
              )}
            >
              {/* A marker slides in from the edge: "you are pointing at this one". */}
              <span
                aria-hidden
                className={cn(
                  "absolute inset-y-0 left-0 w-0.5 origin-left bg-signal transition-transform duration-150 ease-snap",
                  selected ? "scale-x-100" : "scale-x-0",
                  onSelect && "group-hover:scale-x-100",
                )}
              />
              <span className="num w-16 shrink-0 text-xs text-ink-3">{item.id}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{item.title}</span>
              {item.assignee && <span className="num hidden shrink-0 text-xs text-ink-3 sm:inline">{item.assignee}</span>}
              {item.stage && <Badge className="hidden shrink-0 sm:inline-flex">{item.stage}</Badge>}
              <StatusLamp status={item.status} className="w-20 shrink-0" />
              {item.age && <span className="num w-14 shrink-0 text-right text-xs text-ink-2">{item.age}</span>}
            </Row>
          </li>
        );
      })}
    </ul>
  );
}
