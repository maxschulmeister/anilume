// The server of the app: the guide for agents (/llms.txt), the API (/api/…) and the files of the build.
// The production server (server.ts) and the dev server (vite.config.ts) use this app, so the API is the same in both.
// vite.config.ts imports this file: keep it without imports of the API (a type import is removed), else each edit
// of an app file restarts the dev server.
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type MiddlewareHandler } from "hono";
import { compress } from "hono/compress";
import { cors } from "hono/cors";
import { isAgentPath, originOf } from "../lib/agent-paths.ts";
import type { Run } from "../lib/api.ts";

export type Api = typeof import("../lib/api.ts");

export interface Options {
  /** Loads the API module at each request (the dev server loads it with Vite, so an edit applies at the next request). */
  readonly api: () => Promise<Api>;
  /** Runs the engine: the engine thread (engine-thread.ts), or a run in the process in a test. */
  readonly run: Run;
  /** The folder of the build. Without it, the app answers only the guide and the API (the dev server serves the files). */
  readonly dist?: string;
}

const NO_STORE = "no-store";

/** Sets the Cache-Control header of a found file (`onFound` of serveStatic comes after the answer is made). */
const cache =
  (value: string): MiddlewareHandler =>
  async (c, next) => {
    await next();
    if (c.res.ok) c.header("Cache-Control", value);
  };

/** Reads the body of a request. A longer body stops at one character more than the limit, so the API refuses it. */
async function readBody(request: Request, limit: number): Promise<string> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return body + decoder.decode();
    body += decoder.decode(value, { stream: true });
    if (body.length > limit) {
      void reader.cancel();
      return body.slice(0, limit + 1);
    }
  }
}

export function createApp({ api, run, dist }: Options): Hono {
  const app = new Hono();
  // gzip or deflate for text of 1 KB or more. Hono's middleware has no brotli.
  app.use(compress());
  // A dev tool on another site can call the API from the browser. The API has no cookies and no login, so it is safe to allow all origins.
  // "/api/*" also matches "/api". An OPTIONS request gets 204 here.
  app.use("/api/*", cors({ origin: "*", allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["content-type"], maxAge: 86400 }));

  app.use(async (c, next) => {
    const url = new URL(c.req.url);
    const path = url.pathname + url.search;
    if (!isAgentPath(path)) return next();
    try {
      const module = await api();
      const body = c.req.method === "POST" ? await readBody(c.req.raw, module.MAX_JSON_LENGTH) : undefined;
      const answer = (await module.respond(c.req.method, path, body, originOf(c.req.header()), run))!;
      return c.body(answer.body, answer.status as 200, { "Content-Type": answer.type, "Cache-Control": NO_STORE });
    } catch (error) {
      // The API did not load, or a request failed: a JSON answer for the agent, not an error page.
      const message = `${(error as Error).message} Send the request again.`;
      return c.body(JSON.stringify({ ok: false, message }), 500, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": NO_STORE });
    }
  });

  if (dist) {
    // The names of these files change with their content: the browser can keep them.
    app.use("/assets/*", cache("public, max-age=31536000, immutable"), serveStatic({ root: dist }));
    app.all("/assets/*", (c) => c.notFound());
    // The browser asks again for the page and the other files at each load, so it gets the newest assets after a deployment.
    app.use(cache("no-cache"), serveStatic({ root: dist }));
    // The page reads its config from the link (`?c=`) and has its own paths.
    app.get("*", serveStatic({ root: dist, path: "index.html" }));
  }
  return app;
}
