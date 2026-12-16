// @vitest-environment jsdom
// A draft the app writes into the composer (a transcript): where the caret goes, and that the app is not told of
// its own change.
import { afterEach, describe, expect, it, vi } from "vitest";
import { caretAfter, writeComposerText } from "../src/core/chat/chat-composer";

describe("caretAfter", () => {
  it("stays at the end when it was at the end", () => {
    expect(caretAfter("Please", "Please do it", 6)).toBe(12);
    expect(caretAfter("", "Hello", 0)).toBe(5);
    expect(caretAfter("abc", "", 3)).toBe(0);
  });

  it("stays where it was when the text before it is unchanged (words added after it)", () => {
    expect(caretAfter("Please", "Please do it", 3)).toBe(3);
    expect(caretAfter("Please", "Please do it", 0)).toBe(0);
  });

  it("keeps its distance from the end when the text after it is unchanged (words added before it)", () => {
    expect(caretAfter("do it", "Please do it", 2)).toBe(9);
  });

  it("goes to the end when the text around it changed, and survives a caret out of range", () => {
    expect(caretAfter("abcdef", "xyz", 3)).toBe(3);
    expect(caretAfter("abcdef", "uvwxyz", 3)).toBe(6);
    expect(caretAfter("abc", "abcd", 99)).toBe(4);
    expect(caretAfter("abc", "abcd", Number.NaN)).toBe(4);
    expect(caretAfter("abc", "abcd", -2)).toBe(0);
  });
});

describe("writeComposerText", () => {
  afterEach(() => void (document.body.innerHTML = ""));
  const box = (text: string) => {
    const el = document.body.appendChild(document.createElement("textarea"));
    el.value = text;
    return el;
  };

  it("writes the text without an input event: the app is not told of its own change", () => {
    const el = box("Hello");
    const heard = vi.fn();
    el.addEventListener("input", heard);
    writeComposerText(el, "Hello there");
    expect(el.value).toBe("Hello there");
    expect(heard).not.toHaveBeenCalled();
  });

  it("keeps the caret of a reader in the box where it makes sense", () => {
    const el = box("Please");
    el.focus();
    el.setSelectionRange(6, 6);
    writeComposerText(el, "Please review it");
    expect([el.selectionStart, el.selectionEnd]).toEqual([16, 16]);
    el.setSelectionRange(2, 4);
    writeComposerText(el, "Please review it today");
    expect([el.selectionStart, el.selectionEnd]).toEqual([2, 4]);
  });

  it("does nothing when the text is already there", () => {
    const el = box("Same");
    el.focus();
    el.setSelectionRange(1, 1);
    writeComposerText(el, "Same");
    expect(el.selectionStart).toBe(1);
  });
});
