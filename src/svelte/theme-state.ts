import { createSubscriber } from "svelte/reactivity";
import type { Theme, ThemeState } from "../core/ui/theme";

/** What `themeState` returns: read `current` in a template, a `$derived` or an `$effect`, and it is followed. */
export interface ThemeStateBinding {
  /** The choice and the theme drawn. */
  readonly current: ThemeState;
}

/**
 * The page's theme, for rendering: `const page = themeState(theme)`, then `page.current.theme`, where `theme` is
 * the one `createTheme()` made for the page. Change it with `theme.set(…)` or `theme.toggle()`. The theme is
 * listened to only while something reads `current`.
 */
export function themeState(theme: Theme): ThemeStateBinding {
  const subscribe = createSubscriber((update) => theme.subscribe(update));
  return {
    get current() {
      subscribe();
      return theme.get();
    },
  };
}
