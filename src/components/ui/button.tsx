import { Button as AriaButton, type ButtonProps as AriaButtonProps } from "react-aria-components";
import { cn } from "@/lib/cn";

export interface ButtonProps extends Omit<AriaButtonProps, "className" | "children"> {
  /** `primary` = the one action that moves work forward. Use at most one per view. */
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  /** Shows a moving hatch (work in progress) and blocks presses. */
  isPending?: boolean;
  className?: string;
  children?: React.ReactNode;
}

const VARIANT = {
  primary: "bg-signal text-on-signal border-ink shadow-plate",
  secondary: "bg-surface text-ink border-ink shadow-plate",
  danger: "bg-surface text-fail border-fail shadow-[2px_2px_0_0_var(--color-fail)]",
  ghost: "bg-transparent text-ink border-transparent data-hovered:border-line data-hovered:bg-surface",
} as const;

const SIZE = { sm: "h-7 px-2.5 text-xs gap-1.5", md: "h-9 px-3.5 text-sm gap-2" } as const;

/**
 * A plate you press. The hard shadow is its travel: it compresses on press instead of glowing.
 */
export function Button({ variant = "secondary", size = "md", isPending, className, children, ...props }: ButtonProps) {
  return (
    <AriaButton
      {...props}
      isPending={isPending}
      className={cn(
        "relative inline-flex select-none items-center justify-center overflow-hidden rounded-sm border font-medium whitespace-nowrap",
        "transition-[transform,box-shadow,background-color] duration-100 ease-snap outline-none",
        "data-focus-visible:focus-ring data-disabled:opacity-45 data-disabled:shadow-none",
        variant !== "ghost" && "data-pressed:translate-x-0.5 data-pressed:translate-y-0.5 data-pressed:shadow-none",
        variant !== "ghost" && "data-hovered:-translate-x-px data-hovered:-translate-y-px data-hovered:shadow-[3px_3px_0_0_var(--color-ink)]",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
    >
      {isPending && (
        <span aria-hidden className="tx-belt absolute inset-0 opacity-35" />
      )}
      <span className="relative inline-flex items-center gap-[inherit]">{children}</span>
    </AriaButton>
  );
}
