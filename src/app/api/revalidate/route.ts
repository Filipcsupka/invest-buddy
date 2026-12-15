import { purgeWebCache } from "@/data/purge";
import { CACHE_TAGS } from "@/data/web-cache";
import { logIngestRequest } from "../ingest/request-log";
import { readBoundedBody } from "../ingest/read-bounded-body";
import { bearerAuthorized } from "../ingest/bearer-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Purges the cached public reads. Bearer INGEST_TOKEN. Optional body `{ "tags": ["scores"] }`; default is all tags. */
async function postHandler(request: Request) {
  const token = process.env.INGEST_TOKEN;
  if (!token) return Response.json({ error: "Revalidate unavailable" }, { status: 503 });
  if (!bearerAuthorized(request.headers.get("authorization"), token)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const known = Object.values(CACHE_TAGS) as string[];
  let tags = known;
  const text = await readBoundedBody(request, 1024);
  if (text === null) return Response.json({ error: "Payload too large" }, { status: 413 });
  if (text.trim()) {
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
    const asked = (raw as { tags?: unknown })?.tags;
    if (!Array.isArray(asked) || asked.length === 0 || asked.some((tag) => typeof tag !== "string" || !known.includes(tag))) return Response.json({ error: "Invalid tags" }, { status: 400 });
    tags = asked as string[];
  }
  if (!purgeWebCache(tags)) return Response.json({ error: "Revalidate failed" }, { status: 500 });
  return Response.json({ revalidated: tags });
}

export const POST = (request: Request) => logIngestRequest("/api/revalidate", request, () => postHandler(request));
