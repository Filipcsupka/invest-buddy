import http from "node:http";
import { Readable } from "node:stream";

export function gateFixtureServer(handler) {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://local");
    if (url.pathname === "/api/ingest/gate" && request.method === "POST") {
      let body = "";
      for await (const chunk of request) body += chunk;
      const data = body ? JSON.parse(body) : {};
      if (data.action) {
        response.setHeader("content-type", "application/json");
        response.end(JSON.stringify({ recorded: true, deadline: new Date(Date.now() + 7200000).toISOString() }));
        return;
      }
      const replay = Object.assign(Readable.from(body ? [body] : []), { url: request.url, method: request.method, headers: request.headers });
      return handler(replay, response);
    }
    if (url.pathname === "/api/ingest/gate" && url.searchParams.get("pending") === "true") {
      const end = response.end.bind(response);
      response.end = (body) => {
        const gate = JSON.parse(String(body));
        if (Array.isArray(gate.symbols)) return end(JSON.stringify({ gates: gate.consumed ? [] : [gate], pendingGates: gate.consumed ? 0 : 1, pendingSymbols: gate.consumed ? 0 : gate.symbols.length }));
        return end(body);
      };
    }
    if (url.pathname === "/api/ingest/gate" && url.searchParams.has("readyForMarketDate")) {
      const end = response.end.bind(response);
      response.end = (body) => end(JSON.stringify({ ready: true, ...JSON.parse(String(body)) }));
    }
    return handler(request, response);
  });
}
