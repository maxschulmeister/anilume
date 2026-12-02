// The production server: the app, the guide for agents and the API, with Node (`bun run start` in the root, after
// `bun run build`). Node removes the types of the .ts files (Node 22.18 or later).
import { serve } from "@hono/node-server";
import type { Server } from "node:http";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import * as api from "../lib/api.ts";
import type { EngineRequest, EngineResponse } from "../lib/engine-protocol.ts";
import { createEngineThread } from "../lib/engine-thread.ts";
import { createApp } from "./app.ts";

const thread = createEngineThread<EngineRequest, EngineResponse>(() => new Worker(new URL("../lib/engine-thread.worker.ts", import.meta.url)));
const app = createApp({ api: async () => api, run: thread.run, dist: fileURLToPath(new URL("../../dist", import.meta.url)) });
// The port from PORT, else 3000 (Railpack and Dokploy do not set PORT). Without a hostname, Node listens on all addresses.
const port = Number(process.env.PORT) || 3000;
const server = serve({ fetch: app.fetch, port }, () => console.log(`The app is at http://localhost:${port}`)) as Server;

// `docker stop` sends SIGTERM and kills the process after 10 s: stop the thread (the requests in the queue get 503)
// and the server. Requests in work get 3 s to end; then the server closes their connections, and Node ends.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    void thread.close();
    server.close();
    server.closeIdleConnections();
    setTimeout(() => server.closeAllConnections(), 3000).unref();
  });
}
