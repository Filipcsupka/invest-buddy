import { describe, expect, it } from "vitest";
import { dialogOpen, firstVisible, isEditing, nextActive, searchShortcut, type FocusCandidate, type ShortcutEvent } from "./keyboard";

const press = (key: string, extra: Partial<ShortcutEvent> = {}): ShortcutEvent => ({ key, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, isComposing: false, repeat: false, defaultPrevented: false, ...extra });

describe("searchShortcut", () => {
  it("toggles on Cmd+K and Ctrl+K, also from a text field", () => {
    expect(searchShortcut(press("k", { metaKey: true }), false)).toBe("toggle");
    expect(searchShortcut(press("K", { ctrlKey: true }), true)).toBe("toggle");
  });
  it("opens on a slash only outside text fields, with or without Shift", () => {
    expect(searchShortcut(press("/"), false)).toBe("open");
    expect(searchShortcut(press("/", { shiftKey: true }), false)).toBe("open");
    expect(searchShortcut(press("/"), true)).toBeNull();
  });
  it("leaves other keys, composition, repeats and handled events alone", () => {
    for (const event of [press("k"), press("/", { ctrlKey: true }), press("k", { metaKey: true, shiftKey: true }), press("k", { ctrlKey: true, altKey: true }), press("k", { metaKey: true, isComposing: true }), press("k", { metaKey: true, repeat: true }), press("k", { metaKey: true, defaultPrevented: true })]) expect(searchShortcut(event, false)).toBeNull();
  });
});

describe("isEditing", () => {
  it("recognises form fields and editable content", () => {
    const target = (value: object) => value as EventTarget;
    expect(isEditing(target({ tagName: "INPUT" }))).toBe(true);
    expect(isEditing(target({ tagName: "TEXTAREA" }))).toBe(true);
    expect(isEditing(target({ tagName: "DIV", isContentEditable: true }))).toBe(true);
    expect(isEditing(target({ tagName: "BUTTON" }))).toBe(false);
    expect(isEditing(null)).toBe(false);
  });
});

describe("nextActive", () => {
  it("moves with the arrow keys and wraps at both ends", () => {
    expect(nextActive("ArrowDown", 0, 3)).toBe(1);
    expect(nextActive("ArrowDown", 2, 3)).toBe(0);
    expect(nextActive("ArrowUp", 0, 3)).toBe(2);
  });
  it("returns null for other keys and for an empty list", () => {
    expect(nextActive("Home", 1, 3)).toBeNull();
    expect(nextActive("ArrowDown", 0, 0)).toBeNull();
  });
});

describe("focus after the dialog closes", () => {
  const shown: FocusCandidate = { isConnected: true, checkVisibility: () => true, getClientRects: () => ({ length: 1 }) };
  const collapsed: FocusCandidate = { isConnected: true, checkVisibility: () => false, getClientRects: () => ({ length: 1 }) };
  const removed: FocusCandidate = { isConnected: false, checkVisibility: () => true, getClientRects: () => ({ length: 1 }) };
  const oldBrowserShown: FocusCandidate = { isConnected: true, getClientRects: () => ({ length: 1 }) };
  const oldBrowserHidden: FocusCandidate = { isConnected: true, getClientRects: () => ({ length: 0 }) };

  it("returns to the first control the reader can see", () => {
    expect(firstVisible([shown, collapsed])).toBe(shown);
    expect(firstVisible([collapsed, removed, null, undefined, shown])).toBe(shown);
    expect(firstVisible([oldBrowserHidden, oldBrowserShown])).toBe(oldBrowserShown);
    expect(firstVisible([collapsed, removed, null])).toBeNull();
  });

  it("asks for visibility including the visibility property, which hides the collapsed side panel", () => {
    const asked: unknown[] = [];
    firstVisible([{ ...shown, checkVisibility: (options) => { asked.push(options); return true; } }]);
    expect(asked).toEqual([{ visibilityProperty: true }]);
  });

  it("sees an open dialog, so the menu leaves Escape to it", () => {
    expect(dialogOpen({ querySelector: (selector: string) => (selector === "dialog[open]" ? ({} as Element) : null) })).toBe(true);
    expect(dialogOpen({ querySelector: () => null })).toBe(false);
  });
});
