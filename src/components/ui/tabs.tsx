import {
  Tab as AriaTab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  type TabListProps,
  type TabPanelProps,
  type TabProps,
  type TabsProps,
} from "react-aria-components";
import { cn } from "@/lib/cn";

/** Tabs. Compose as `<Tabs><TabList><Tab id>…</Tab></TabList><TabPanel id>…</TabPanel></Tabs>`. */
export function Tabs({ className, ...props }: Omit<TabsProps, "className"> & { className?: string }) {
  return <AriaTabs {...props} className={cn("flex flex-col", className)} />;
}

export function TabList<T extends object>({ className, ...props }: Omit<TabListProps<T>, "className"> & { className?: string }) {
  return <AriaTabList {...props} className={cn("flex gap-0 border-b border-line", className)} />;
}

export function Tab({ className, children, ...props }: Omit<TabProps, "className" | "children"> & { className?: string; children?: React.ReactNode }) {
  return (
    <AriaTab
      {...props}
      className={cn(
        "label group relative -mb-px cursor-default px-3 py-2.5 text-ink-3 outline-none transition-colors duration-150",
        "data-hovered:text-ink data-selected:text-ink data-focus-visible:focus-ring data-disabled:opacity-40",
        className,
      )}
    >
      {children}
      {/* The marker grows from the centre: selection is a physical flag being set. */}
      <span
        aria-hidden
        className="absolute inset-x-2 bottom-0 h-0.5 origin-center scale-x-0 bg-signal transition-transform duration-200 ease-snap group-data-selected:scale-x-100"
      />
    </AriaTab>
  );
}

export function TabPanel({ className, ...props }: Omit<TabPanelProps, "className"> & { className?: string }) {
  return <AriaTabPanel {...props} className={cn("pt-3.5 outline-none data-focus-visible:focus-ring", className)} />;
}
