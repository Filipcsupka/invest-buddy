import { afterEach, beforeEach, expect, it, vi } from "vitest";

const warmWebCaches = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/data/store", () => ({ warmWebCaches }));
import { POST } from "./route";

const originalToken = process.env.INGEST_TOKEN;
beforeEach(() => { process.env.INGEST_TOKEN = "secret"; warmWebCaches.mockClear(); });
afterEach(() => { if (originalToken === undefined) delete process.env.INGEST_TOKEN; else process.env.INGEST_TOKEN = originalToken; });

const request = (authorization?: string) => new Request("http://localhost/api/warm", { method: "POST", headers: authorization ? { authorization } : {} });

it("requires the ingest bearer token", async () => {
  expect((await POST(request())).status).toBe(401);
  expect((await POST(request("Bearer wrong"))).status).toBe(401);
  expect(warmWebCaches).not.toHaveBeenCalled();
});

it("warms the shared dashboard reads before responding", async () => {
  let release!: () => void;
  warmWebCaches.mockImplementationOnce(() => new Promise<boolean>((resolve) => { release = () => resolve(true); }));
  const response = POST(request("Bearer secret"));
  await vi.waitFor(() => expect(warmWebCaches).toHaveBeenCalledOnce());
  release();
  expect((await response).status).toBe(200);
});

it("reports a failed warm-up to the daily job", async () => {
  warmWebCaches.mockResolvedValueOnce(false);
  expect((await POST(request("Bearer secret"))).status).toBe(503);
});
