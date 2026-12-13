import type { IconName } from "../ui/icon";

/** The icon for each kind of tool an agent names. Kinds are open words: one that is not here gets no icon. */
export const TOOL_ICON: Readonly<Record<string, IconName>> = {
  read: "file",
  edit: "edit",
  delete: "minus",
  move: "folder",
  search: "search",
  execute: "terminal",
  think: "more",
  fetch: "external",
  switch_mode: "refresh",
};
