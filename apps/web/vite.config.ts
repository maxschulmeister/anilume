/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { defineConfig, type Connect, type Plugin } from "vite";
import { isAgentPath } from "./src/lib/agent-paths.ts";

/** The API module. The config does not import it: each file that the config imports restarts the dev server when it changes. */
type Api = typeof import("./src/lib/api.ts");
const API = "./src/lib/api.ts";

/** Reads the body of a request. A longer body stops at one character more than the limit, so the API refuses it. */
async function readBody(request: IncomingMessage, limit: number): Promise<string> {
  let body = "";
  request.setEncoding("utf8");
  for await (const chunk of request) {
    body += chunk as string;
    if (body.length > limit) return body.slice(0, limit + 1);
  }
  return body;
}

/**
 * The guide for agents (/llms.txt) and the local API (/api/…) in the dev server and the preview server.
 * The API loads at the first request: the dev server loads it with Vite (an edit of an app file or of the engine
 * applies at the next request), the preview server with Node.
 */
const agentApi = (): Plugin => {
  const handler =
    (load: () => Promise<Api>): Connect.NextHandleFunction =>
    (request: IncomingMessage, response: ServerResponse, next) => {
      const url = request.url ?? "/";
      if (!isAgentPath(url)) return next();
      void (async () => {
        const api = await load();
        const body = request.method === "POST" ? await readBody(request, api.MAX_JSON_LENGTH) : undefined;
        const answer = api.respond(request.method ?? "GET", url, body, request.headers.host ?? "localhost");
        if (!answer) return next();
        response.writeHead(answer.status, { "Content-Type": answer.type, "Cache-Control": "no-store" });
        response.end(answer.body);
      })().catch(next);
    };
  return {
    name: "agent-api",
    configureServer: (server) => void server.middlewares.use(handler(() => server.ssrLoadModule(API.slice(1)) as Promise<Api>)),
    // A URL that the bundler of the config does not follow. Node removes the types of the .ts files.
    configurePreviewServer: (server) => void server.middlewares.use(handler(() => import(new URL(API, import.meta.url).href) as Promise<Api>)),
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
