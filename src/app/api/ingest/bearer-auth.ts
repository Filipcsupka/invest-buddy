import { createHash, timingSafeEqual } from "node:crypto";

export function bearerAuthorized(header: string | null, token: string): boolean {
  const supplied = header?.startsWith("Bearer ") ? header.slice(7) : "";
  const a = createHash("sha256").update(supplied).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b) && supplied.length > 0;
}
