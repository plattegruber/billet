import { cn } from "@/lib/cn";

/** A keyboard key. `<Kbd>⌘</Kbd><Kbd>K</Kbd>` */
export function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      {...props}
      className={cn(
        "num inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-b-2 border-ink-3 bg-surface px-1 text-[11px] text-ink-2",
        className,
      )}
    />
  );
}
