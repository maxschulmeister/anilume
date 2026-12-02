/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { getRequestListener } from "@hono/node-server";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { defineConfig, type Plugin } from "vite";
import { isAgentPath } from "./src/lib/agent-paths.ts";
import type { EngineRequest, EngineResponse } from "./src/lib/engine-protocol.ts";
import { createEngineThread } from "./src/lib/engine-thread.ts";
import { createApp, type Api } from "./src/server/app.ts";

/**
 * The guide for agents (/llms.txt) and the local API (/api/…) in the dev server: the app of the production server
 * (src/server/app.ts), without the files of the build. The config does not import the API module: each file that the
 * config imports restarts the dev server when it changes. Vite loads the API at each request, so an edit of an app
 * file applies at the next request. The engine runs in a worker thread with a time limit, so that the server stays
 * free during a long calculation. Node loads the thread file (Node removes the types).
 */
const agentApi = (): Plugin => ({
  name: "agent-api",
  configureServer: (server) => {
    const thread = createEngineThread<EngineRequest, EngineResponse>(() => new Worker(new URL("./src/lib/engine-thread.worker.ts", import.meta.url)));
    server.httpServer?.once("close", () => void thread.close());
    // The thread loads the engine without Vite: after an edit, the next request gets a new thread with the new code.
    server.watcher.on("change", thread.reset);
    const app = createApp({ api: () => server.ssrLoadModule("/src/lib/api.ts") as Promise<Api>, run: thread.run });
    const listener = getRequestListener(app.fetch);
    server.middlewares.use((request, response, next) => (isAgentPath(request.url ?? "/") ? void listener(request, response) : next()));
  },
});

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
