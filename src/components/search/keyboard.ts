export type ShortcutEvent = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "isComposing" | "repeat" | "defaultPrevented">;
export type SearchShortcut = "toggle" | "open";

export function searchShortcut(event: ShortcutEvent, editing: boolean): SearchShortcut | null {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey) return null;
  const command = event.metaKey || event.ctrlKey;
  if (command) return !event.shiftKey && event.key.toLowerCase() === "k" ? "toggle" : null;
  return event.key === "/" && !editing ? "open" : null;
}

export function isEditing(target: EventTarget | null): boolean {
  const element = target as Partial<HTMLElement> | null;
  return Boolean(element?.isContentEditable) || ["INPUT", "TEXTAREA", "SELECT"].includes(element?.tagName ?? "");
}

export function nextActive(key: string, active: number, count: number): number | null {
  if (count === 0) return null;
  if (key === "ArrowDown") return (active + 1) % count;
  if (key === "ArrowUp") return (active - 1 + count) % count;
  return null;
}

export type FocusCandidate = { isConnected: boolean; checkVisibility?: (options?: { visibilityProperty?: boolean }) => boolean; getClientRects: () => { length: number } };

export function firstVisible<T extends FocusCandidate>(candidates: readonly (T | null | undefined)[]): T | null {
  for (const candidate of candidates) {
    if (!candidate?.isConnected) continue;
    if (candidate.checkVisibility ? candidate.checkVisibility({ visibilityProperty: true }) : candidate.getClientRects().length > 0) return candidate;
  }
  return null;
}

export const dialogOpen = (root: Pick<Document, "querySelector">) => Boolean(root.querySelector("dialog[open]"));
