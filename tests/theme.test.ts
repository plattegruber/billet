// @vitest-environment jsdom
// The page's theme: what it draws, what it keeps, and when it follows the system.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTheme, type Theme } from "../src/core/ui/theme";
import { useTheme } from "../src/react/use-theme";
import ThemeHost from "./fixtures/ThemeHost.svelte";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A system whose colour scheme the test sets. */
function system(dark: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    matches: dark,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  vi.spyOn(window, "matchMedia").mockImplementation(() => media as unknown as MediaQueryList);
  return {
    set: (next: boolean) => {
      media.matches = next;
      listeners.forEach((fn) => fn());
    },
    listening: () => listeners.size,
  };
}

const drawn = () => document.documentElement.dataset.theme;
const themes: Theme[] = [];
const make = (...args: Parameters<typeof createTheme>) => {
  const theme = createTheme(...args);
  themes.push(theme);
  return theme;
};

beforeEach(() => {
  // jsdom has no matchMedia of its own
  if (!window.matchMedia) window.matchMedia = (() => ({})) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  themes.splice(0).forEach((theme) => theme.destroy());
  delete document.documentElement.dataset.theme;
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("createTheme", () => {
  it("follows the system until the reader chooses, and draws what it says", () => {
    const os = system(true);
    const theme = make();
    expect(theme.get()).toEqual({ choice: "system", theme: "dark" });
    expect(drawn()).toBe("dark");
    os.set(false);
    expect(theme.get()).toEqual({ choice: "system", theme: "light" });
    expect(drawn()).toBe("light");
  });

  it("stops following the system once the reader chooses, and follows it again on `system`", () => {
    const os = system(false);
    const theme = make();
    theme.set("dark");
    os.set(false);
    os.set(true);
    os.set(false);
    expect(theme.get()).toEqual({ choice: "dark", theme: "dark" });
    expect(drawn()).toBe("dark");
    theme.set("system");
    expect(theme.get()).toEqual({ choice: "system", theme: "light" });
  });

  it("toggles to the theme not drawn, as a function on its own", () => {
    system(true);
    const { toggle, get } = make();
    toggle();
    expect(get()).toEqual({ choice: "light", theme: "light" });
    toggle();
    expect(get()).toEqual({ choice: "dark", theme: "dark" });
  });

  it("keeps the reader's choice under its key, starts from it, and ignores what is not a choice", () => {
    system(false);
    make({ storageKey: "t" }).set("dark");
    expect(localStorage.getItem("t")).toBe("dark");
    expect(make({ storageKey: "t" }).get()).toEqual({ choice: "dark", theme: "dark" });
    localStorage.setItem("t", "purple");
    expect(make({ storageKey: "t", initial: "light" }).get()).toEqual({ choice: "light", theme: "light" });
    // without a key nothing is kept
    make().set("dark");
    expect(localStorage.length).toBe(1);
  });

  it("goes on when storage refuses", () => {
    system(false);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const theme = make({ storageKey: "t" });
    theme.set("dark");
    expect(drawn()).toBe("dark");
  });

  it("tells its listeners once per change, with the same object until something changes", () => {
    const os = system(false);
    const theme = make();
    const seen = vi.fn();
    const stop = theme.subscribe(seen);
    const before = theme.get();
    theme.set("system");
    os.set(false);
    expect(seen).not.toHaveBeenCalled();
    expect(theme.get()).toBe(before);
    theme.set("dark");
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenLastCalledWith({ choice: "dark", theme: "dark" });
    stop();
    theme.set("light");
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("stops listening to the system when destroyed, and sets the attribute on the root it was given", () => {
    const os = system(false);
    const root = document.createElement("div");
    const theme = createTheme({ root, initial: "dark" });
    expect(root.dataset.theme).toBe("dark");
    expect(drawn()).toBeUndefined();
    expect(os.listening()).toBe(1);
    theme.destroy();
    expect(os.listening()).toBe(0);
  });
});

describe("the shells", () => {
  it("react: useTheme renders again when the theme changes", () => {
    system(false);
    const theme = make();
    const el = document.body.appendChild(document.createElement("div"));
    const root = createRoot(el);
    const Show = () => createElement("output", null, `${useTheme(theme).choice}:${useTheme(theme).theme}`);
    act(() => root.render(createElement(Show)));
    expect(el.textContent).toBe("system:light");
    act(() => theme.set("dark"));
    expect(el.textContent).toBe("dark:dark");
    act(() => root.unmount());
    el.remove();
  });

  it("svelte: themeState follows the theme while something reads it", () => {
    system(false);
    const theme = make();
    const el = document.body.appendChild(document.createElement("div"));
    const host = mount(ThemeHost, { target: el, props: { theme } });
    flushSync();
    expect(el.textContent).toBe("system:light");
    theme.set("dark");
    flushSync();
    expect(el.textContent).toBe("dark:dark");
    unmount(host);
    el.remove();
  });
});
