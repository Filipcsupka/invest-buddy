import { insiderEvents, type InsiderEvent } from "@/db/insiders";
import { canSeeStockData, limitFor, type Viewer } from "@/viewer/viewer";
import { withinDays } from "./depth";

export async function viewerInsiderEvents(viewer: Viewer, ticker?: string): Promise<InsiderEvent[]> {
  if (process.env.DATA_MODE === "fixture" || !canSeeStockData(viewer)) return [];
  return withinDays(await insiderEvents(ticker), limitFor(viewer, "insiderDays"));
}
