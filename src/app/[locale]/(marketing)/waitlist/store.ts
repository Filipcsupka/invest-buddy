import { waitlistDeps } from "@/waitlist/runtime";

export function waitlistStore(): ReturnType<typeof waitlistDeps> {
  try { return waitlistDeps(); } catch { return null; }
}
