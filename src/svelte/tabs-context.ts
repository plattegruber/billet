import { getContext, setContext } from "svelte";

export interface TabsContext {
  selected: string | undefined;
  baseId: string;
}
const KEY = Symbol("billet-tabs");
export const setTabs = (ctx: TabsContext) => setContext(KEY, ctx);
export const getTabs = () => getContext<TabsContext>(KEY);
