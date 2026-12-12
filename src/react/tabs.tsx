import { type ReactNode } from "react";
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
import { TABS } from "../core/ui/tabs";

type ClassName<P> = Omit<P, "className"> & { className?: string };

export const Tabs = ({ className, ...props }: ClassName<TabsProps>) => (
  <AriaTabs {...props} className={TABS.root(className)} />
);
export const TabList = <T extends object>({ className, ...props }: ClassName<TabListProps<T>>) => (
  <AriaTabList {...props} className={TABS.list(className)} />
);
export function Tab({
  className,
  children,
  ...props
}: ClassName<Omit<TabProps, "children">> & { children?: ReactNode }) {
  return (
    <AriaTab {...props} className={TABS.tab(className)}>
      {children}
      <span aria-hidden className={TABS.marker} />
    </AriaTab>
  );
}
export const TabPanel = ({ className, ...props }: ClassName<TabPanelProps>) => (
  <AriaTabPanel {...props} className={TABS.panel(className)} />
);
