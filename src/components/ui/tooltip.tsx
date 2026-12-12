import { Focusable, Tooltip as AriaTooltip, TooltipTrigger, type TooltipProps as AriaTooltipProps } from "react-aria-components";
import { cn } from "@/lib/cn";

export interface TooltipProps extends Omit<AriaTooltipProps, "children" | "className"> {
  /** Tooltip text. */
  content: React.ReactNode;
  /** The trigger: a Billet `Button` (or any React Aria pressable), or a plain DOM element, which is made focusable for you. */
  children: React.ReactElement;
  delay?: number;
  className?: string;
}

/** Hover/focus hint. Ink-on-paper inverted so it reads as an annotation, not a surface. */
export function Tooltip({ content, children, delay = 300, className, ...props }: TooltipProps) {
  return (
    <TooltipTrigger delay={delay} closeDelay={0}>
      {typeof children.type === "string" ? <Focusable>{children as React.ReactElement<React.DOMAttributes<Element>, string>}</Focusable> : children}
      <AriaTooltip
        offset={6}
        {...props}
        className={cn(
          "max-w-64 rounded-xs bg-ink px-2 py-1 text-xs text-paper",
          "data-entering:animate-enter",
          className,
        )}
      >
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
