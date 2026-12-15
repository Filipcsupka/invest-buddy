import { warmWebCaches } from "@/data/store";
import { logIngestRequest } from "../ingest/request-log";
import { bearerAuthorized } from "../ingest/bearer-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function postHandler(request: Request) {
  const token = process.env.INGEST_TOKEN;
  if (!token) return Response.json({ error: "Warm unavailable" }, { status: 503 });
  if (!bearerAuthorized(request.headers.get("authorization"), token)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!await warmWebCaches()) return Response.json({ error: "Warm failed" }, { status: 503 });
  return Response.json({ warmed: true });
}

export const POST = (request: Request) => logIngestRequest("/api/warm", request, () => postHandler(request));
