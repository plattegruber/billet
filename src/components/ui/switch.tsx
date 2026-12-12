import { Switch as AriaSwitch, type SwitchProps as AriaSwitchProps } from "react-aria-components";
import { cn } from "@/lib/cn";

export interface SwitchProps extends Omit<AriaSwitchProps, "className" | "children"> {
  className?: string;
  children?: React.ReactNode;
}

/** A breaker switch: square handle, hatched track when off, signal colour when on. */
export function Switch({ className, children, ...props }: SwitchProps) {
  return (
    <AriaSwitch {...props} className={cn("group inline-flex cursor-default items-center gap-2 text-sm text-ink data-disabled:opacity-45", className)}>
      <span
        className={cn(
          "tx-hatch relative h-5 w-9 shrink-0 rounded-xs border border-ink bg-sunk text-ink-3 transition-colors duration-150",
          "group-data-selected:bg-signal group-data-selected:bg-none group-data-focus-visible:focus-ring",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-3.5 rounded-xs border border-ink bg-surface transition-transform duration-200 ease-settle",
            "group-data-pressed:scale-x-125 group-data-selected:translate-x-4",
          )}
        />
      </span>
      {children}
    </AriaSwitch>
  );
}
