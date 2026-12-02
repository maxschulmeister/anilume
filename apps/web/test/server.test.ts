import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import type { Run } from "../src/lib/api.ts";
import { handleRequest } from "../src/lib/engine-protocol.ts";
import { createApp } from "../src/server/app.ts";

/** The engine in the process of the test (see api.test.ts). */
const here: Run = async (request) => ({ kind: "done", value: handleRequest(request) });
const api = () => import("../src/lib/api.ts");

/** A small build: index.html, a hashed asset, and a file from public/. */
const dist = mkdtempSync(join(tmpdir(), "color-dist-"));
mkdirSync(join(dist, "assets"));
writeFileSync(join(dist, "index.html"), "<!doctype html><title>Color</title>");
const script = `console.log(${JSON.stringify("x".repeat(4000))});`;
writeFileSync(join(dist, "assets", "index-Ab12Cd34.js"), script);
writeFileSync(join(dist, "favicon.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");

const app = createApp({ api, run: here, dist });
const brand = JSON.stringify({ palettes: { brand: { color: "#ff5a1f" } } });

describe("the guide and the API", () => {
  test("/llms.txt names the address of the request, with https behind a proxy", async () => {
    const response = await app.request("/llms.txt", { headers: { host: "color.example.com", "x-forwarded-proto": "https" } });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toContain("https://color.example.com/api/theme");
  });

  test("GET and POST /api/theme give the palettes", async () => {
    const get = await app.request(`/api/theme?config=${encodeURIComponent(brand)}`, { headers: { host: "localhost:3000" } });
    const post = await app.request("/api/theme", { method: "POST", body: brand, headers: { host: "localhost:3000" } });
    for (const response of [get, post]) {
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
      expect(response.headers.get("cache-control")).toBe("no-store");
      const body = await response.json();
      expect(body.palettes[0].light).toContain("#ff5a1f");
      expect(body.link).toMatch(/^http:\/\/localhost:3000\/\?c=v1\./);
    }
  });

  test("format=css gives the code as text", async () => {
    const response = await app.request(`/api/theme?format=css&config=${encodeURIComponent(brand)}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/css; charset=utf-8");
  });

  test("a body longer than the limit: the server stops to read it and gives the message of the API", async () => {
    const { MAX_JSON_LENGTH } = await api();
    // A body that never ends: the answer comes only if the server stops to read at the limit.
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => controller.enqueue(new TextEncoder().encode(`{"palettes":{},"$schema":"${"x".repeat(MAX_JSON_LENGTH)}`)),
    });
    const response = await app.request("/api/theme", { method: "POST", body, duplex: "half" } as RequestInit);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, message: expect.stringContaining("too long") });
  });

  test("an unknown API path: 404 as JSON", async () => {
    const response = await app.request("/api/unknown");
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await response.json()).ok).toBe(false);
  });

  test("a failure of the engine thread or of the API module: 500 as JSON, not an error page", async () => {
    const broken: Run = () => Promise.reject(new Error("The engine thread stopped."));
    const failing = [createApp({ api, run: broken }), createApp({ api: () => Promise.reject(new Error("No module.")), run: here })];
    for (const app of failing) {
      const response = await app.request(`/api/theme?config=${encodeURIComponent(brand)}`);
      expect(response.status).toBe(500);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
      expect(await response.json()).toEqual({ ok: false, message: expect.stringMatching(/\. Send the request again\.$/) });
    }
  });
});

describe("the files of the build", () => {
  test("a hashed asset is cached for one year", async () => {
    const response = await app.request("/assets/index-Ab12Cd34.js");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/javascript/);
    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(await response.text()).toBe(script);
  });

  test("an asset that is not there: 404, not the page", async () => {
    expect((await app.request("/assets/index-old.js")).status).toBe(404);
  });

  test("the page, a link with a config and a client path give index.html, which the browser checks each time", async () => {
    for (const path of ["/", "/index.html", "/?c=v1.abc", "/some/path"]) {
      const response = await app.request(path);
      expect(response.status, path).toBe(200);
      expect(response.headers.get("content-type")).toMatch(/^text\/html/);
      expect(response.headers.get("cache-control")).toBe("no-cache");
      expect(await response.text()).toContain("<title>Color</title>");
    }
  });

  test("another file of the build", async () => {
    const response = await app.request("/favicon.svg");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^image\/svg\+xml/);
  });

  test("text is compressed with gzip when the client accepts it", async () => {
    const response = await app.request("/assets/index-Ab12Cd34.js", { headers: { "accept-encoding": "gzip, br" } });
    expect(response.headers.get("content-encoding")).toBe("gzip");
    expect(gunzipSync(Buffer.from(await response.arrayBuffer())).toString()).toBe(script);
  });
});

describe("the API from a browser on another site (CORS)", () => {
  const origin = { Origin: "http://localhost:4321" };

  test("each answer of the API allows each origin, also an error", async () => {
    const answers = [
      await app.request(`/api/theme?config=${encodeURIComponent(brand)}`, { headers: origin }),
      await app.request("/api/theme", { method: "POST", headers: { ...origin, "Content-Type": "application/json" }, body: brand }),
      await app.request("/api/theme?config=nojson", { headers: origin }),
      await app.request("/api/schema", { headers: origin }),
      await app.request("/api", { headers: origin }),
    ];
    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 400, 200, 404]);
    for (const answer of answers) expect(answer.headers.get("access-control-allow-origin")).toBe("*");
    const broken = createApp({ api, run: () => Promise.reject(new Error("The engine thread stopped.")) });
    const failed = await broken.request(`/api/theme?config=${encodeURIComponent(brand)}`, { headers: origin });
    expect(failed.status).toBe(500);
    expect(failed.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("the pre-check of the browser (OPTIONS) gets 204 with the methods, the header and the cache time", async () => {
    for (const path of ["/api/theme", "/api/schema"]) {
      const response = await app.request(path, {
        method: "OPTIONS",
        headers: { ...origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
      });
      expect(response.status).toBe(204);
      expect(response.headers.get("access-control-allow-origin")).toBe("*");
      expect(response.headers.get("access-control-allow-methods")).toBe("GET,POST,OPTIONS");
      expect(response.headers.get("access-control-allow-headers")).toBe("content-type");
      expect(response.headers.get("access-control-max-age")).toBe("86400");
      expect(response.headers.get("access-control-allow-credentials")).toBeNull();
    }
  });

  test("the page and the files do not get CORS headers", async () => {
    expect((await app.request("/", { headers: origin })).headers.get("access-control-allow-origin")).toBeNull();
  });
});
