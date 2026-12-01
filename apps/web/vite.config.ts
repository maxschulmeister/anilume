/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { defineConfig, type Connect, type Plugin } from "vite";
import { isAgentPath } from "./src/lib/agent-paths.ts";
import { respond } from "./src/lib/api.ts";
import { MAX_JSON_LENGTH } from "./src/lib/url.ts";

/** Reads the body of a request. A longer body stops at one character more than the limit, so the API refuses it. */
async function readBody(request: IncomingMessage): Promise<string> {
  let body = "";
  request.setEncoding("utf8");
  for await (const chunk of request) {
    body += chunk as string;
    if (body.length > MAX_JSON_LENGTH) return body.slice(0, MAX_JSON_LENGTH + 1);
  }
  return body;
}

/** The guide for agents (/llms.txt) and the local API (/api/…) in the dev server and the preview server. */
const agentApi = (): Plugin => {
  const handle: Connect.NextHandleFunction = (request: IncomingMessage, response: ServerResponse, next) => {
    const url = request.url ?? "/";
    if (!isAgentPath(url)) return next();
    void (async () => {
      const body = request.method === "POST" ? await readBody(request) : undefined;
      const answer = respond(request.method ?? "GET", url, body, request.headers.host ?? "localhost");
      if (!answer) return next();
      response.writeHead(answer.status, { "Content-Type": answer.type, "Cache-Control": "no-store" });
      response.end(answer.body);
    })().catch(next);
  };
  return {
    name: "agent-api",
    configureServer: (server) => void server.middlewares.use(handle),
    configurePreviewServer: (server) => void server.middlewares.use(handle),
  };
};

export default defineConfig({
  plugins: [react(), tailwindcss(), agentApi()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Listen on all addresses. The default is `localhost` only, which on some systems is IPv6 only:
  // then 127.0.0.1, a forwarded port and another machine get no answer.
  server: { host: true },
  preview: { host: true },
  worker: { format: "es" },
  // Some tests run the engine, which is slow (about 1 s for the default colors), and the projects run in parallel.
  test: { name: "web", testTimeout: 30_000 },
});
