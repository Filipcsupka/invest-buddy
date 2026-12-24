export const previewRequested = (search: string) => new URLSearchParams(search).get("view") === "free";

export function onReturn(view: Pick<Window, "addEventListener" | "removeEventListener">, page: Pick<Document, "addEventListener" | "removeEventListener" | "visibilityState">, refresh: () => void): () => void {
  const visible = () => {
    if (page.visibilityState === "visible") refresh();
  };
  view.addEventListener("focus", refresh);
  page.addEventListener("visibilitychange", visible);
  return () => {
    view.removeEventListener("focus", refresh);
    page.removeEventListener("visibilitychange", visible);
  };
}
