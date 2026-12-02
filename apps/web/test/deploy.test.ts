import { expect, test } from "vitest";
import { originOf } from "../src/lib/agent-paths.ts";

test("the origin of a request: http and the Host header", () => {
  expect(originOf({ host: "localhost:5173" })).toBe("http://localhost:5173");
  expect(originOf({})).toBe("http://localhost");
});

test("behind a proxy with HTTPS, the origin has the scheme of the proxy", () => {
  expect(originOf({ host: "color.example.com", "x-forwarded-proto": "https" })).toBe("https://color.example.com");
  // A chain of proxies: the first value is the one of the client.
  expect(originOf({ host: "color.example.com", "x-forwarded-proto": "https, http" })).toBe("https://color.example.com");
  // Only http and https.
  expect(originOf({ host: "color.example.com", "x-forwarded-proto": "javascript" })).toBe("http://color.example.com");
});
