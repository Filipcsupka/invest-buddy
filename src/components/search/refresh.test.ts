import { expect, it, vi } from "vitest";
import { onReturn, previewRequested } from "./refresh";

it("reads the free preview from a query string", () => {
  expect(previewRequested("?view=free")).toBe(true);
  expect(previewRequested("?q=nv&view=free")).toBe(true);
  for (const search of ["", "?view=paid", "?preview=free", "?view=FREE"]) expect(previewRequested(search), search).toBe(false);
});

it("refreshes when the window regains focus or the page becomes visible, and stops after the dialog closes", () => {
  const view = new EventTarget();
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
  const refresh = vi.fn();
  const stop = onReturn(view as unknown as Window, page as unknown as Document, () => refresh());
  view.dispatchEvent(new Event("focus"));
  expect(refresh).toHaveBeenCalledTimes(1);
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  expect(refresh).toHaveBeenCalledTimes(1);
  page.visibilityState = "visible";
  page.dispatchEvent(new Event("visibilitychange"));
  expect(refresh).toHaveBeenCalledTimes(2);
  stop();
  view.dispatchEvent(new Event("focus"));
  page.dispatchEvent(new Event("visibilitychange"));
  expect(refresh).toHaveBeenCalledTimes(2);
});
