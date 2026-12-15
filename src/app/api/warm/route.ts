import { createHash, timingSafeEqual } from "node:crypto";
import { warmWebCaches } from "@/data/store";
import { logIngestRequest } from "../ingest/request-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function postHandler(request: Request) {
  const token = process.env.INGEST_TOKEN;
  if (!token) return Response.json({ error: "Warm unavailable" }, { status: 503 });
  const supplied = request.headers.get("authorization")?.startsWith("Bearer ") ? request.headers.get("authorization")!.slice(7) : "";
  const a = createHash("sha256").update(supplied).digest();
  const b = createHash("sha256").update(token).digest();
  if (!timingSafeEqual(a, b) || !supplied) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!await warmWebCaches()) return Response.json({ error: "Warm failed" }, { status: 503 });
  return Response.json({ warmed: true });
}

export const POST = (request: Request) => logIngestRequest("/api/warm", request, () => postHandler(request));
