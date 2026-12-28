import { afterEach, expect, test, vi } from "vitest";
import worker from "./worker.js";

afterEach(() => vi.unstubAllGlobals());

test("forwards the request and overwrites the headers a visitor could forge", async () => {
  const backend = vi.fn(async () => new Response());
  vi.stubGlobal("fetch", backend);
  const request = new Request("https://app.example.workers.dev/api/visits?a=1", {
    method: "POST",
    headers: { Cookie: "s=1", "CF-Connecting-IP": "203.0.113.7", "X-Client-IP": "forged", "X-Proxy-Secret": "forged" },
    body: "{}",
  });

  await worker.fetch(request, { API_ORIGIN: "https://api.example.com", PROXY_SECRET: "secret" });

  const [sent, init] = backend.mock.calls[0];
  expect(sent.url).toBe("https://api.example.com/api/visits?a=1");
  expect([sent.method, await sent.text()]).toEqual(["POST", "{}"]);
  expect(sent.headers.get("Cookie")).toBe("s=1");
  expect(sent.headers.get("X-Proxy-Secret")).toBe("secret");
  expect(sent.headers.get("X-Client-IP")).toBe("203.0.113.7");
  expect(init).toEqual({ redirect: "manual" });
});
