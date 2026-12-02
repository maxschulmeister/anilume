/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { defineConfig, type Connect, type Plugin } from "vite";
import { allowedHosts, isAgentPath, originOf } from "./src/lib/agent-paths.ts";
import type { EngineRequest, EngineResponse } from "./src/lib/engine-protocol.ts";
import { createEngineThread } from "./src/lib/engine-thread.ts";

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
 * The API loads at the first request: the dev server loads it with Vite (an edit of an app file applies at the next
 * request), the preview server with Node. The engine runs in a worker thread with a time limit, so that the server
 * stays free during a long calculation. Node loads the thread file in both servers (Node removes the types).
 */
const agentApi = (): Plugin => {
  const thread = createEngineThread<EngineRequest, EngineResponse>(() => new Worker(new URL("./src/lib/engine-thread.worker.ts", import.meta.url)));
  const handler =
    (load: () => Promise<Api>): Connect.NextHandleFunction =>
    (request: IncomingMessage, response: ServerResponse, next) => {
      const url = request.url ?? "/";
      if (!isAgentPath(url)) return next();
      void (async () => {
        const api = await load();
        const body = request.method === "POST" ? await readBody(request, api.MAX_JSON_LENGTH) : undefined;
        const answer = await api.respond(request.method ?? "GET", url, body, originOf(request.headers), thread.run);
        if (!answer) return next();
        response.writeHead(answer.status, { "Content-Type": answer.type, "Cache-Control": "no-store" });
        response.end(answer.body);
      })().catch((error: Error) => {
        // The API did not load, or a request failed: a JSON answer for the agent, not the error page of the server.
        response.writeHead(500, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        response.end(JSON.stringify({ ok: false, message: `${error.message} Send the request again.` }));
      });
    };
  return {
    name: "agent-api",
    configureServer: (server) => {
      server.httpServer?.once("close", () => void thread.close());
      // The thread loads the engine without Vite: after an edit, the next request gets a new thread with the new code.
      server.watcher.on("change", thread.reset);
      server.middlewares.use(handler(() => server.ssrLoadModule(API.slice(1)) as Promise<Api>));
    },
    configurePreviewServer: (server) => {
      server.httpServer.once("close", () => void thread.close());
      // A URL that the bundler of the config does not follow. Node removes the types of the .ts files.
      server.middlewares.use(handler(() => import(new URL(API, import.meta.url).href) as Promise<Api>));
    },
  };
};

export default defineConfig({
  plugins: [react(), tailwindcss(), agentApi()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Listen on all addresses. The default is `localhost` only, which on some systems is IPv6 only:
  // then 127.0.0.1, a forwarded port and another machine get no answer.
  server: { host: true },
  // A deployment (for example with Dokploy) gives its domain in ALLOWED_HOSTS; else Vite refuses requests for it.
  preview: { host: true, allowedHosts: allowedHosts(process.env.ALLOWED_HOSTS) },
  worker: { format: "es" },
  // Some tests run the engine, which is slow (about 1 s for the default colors), and the projects run in parallel.
  test: { name: "web", testTimeout: 30_000 },
});
