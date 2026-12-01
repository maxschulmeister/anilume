import { configSchema, toCss, toJson, toShadcn, toTailwind, type Config, type Mode, type PaletteResult } from "@color/engine";
import { isAgentPath } from "./agent-paths.ts";
import { handleRequest } from "./engine-protocol.ts";
import { guide } from "./guide.ts";
import { exportRoles, selectRoles } from "./roles.ts";
import { problemsOf } from "./table.ts";
import { decodeRoles, encodeConfig, encodeRoles, MAX_JSON_LENGTH, readConfigJson } from "./url.ts";

// The local API for agents. The dev server and the preview server send their requests here (see vite.config.ts).
// It only calculates: it does not write files and does not change an open app.

/** The longest body of a request. The plugin stops to read a body after it. */
export { MAX_JSON_LENGTH } from "./url.ts";

export interface Answer {
  readonly status: number;
  readonly type: string;
  readonly body: string;
}

const JSON_TYPE = "application/json; charset=utf-8";
const CSS_TYPE = "text/css; charset=utf-8";
const PATHS = "Use GET /llms.txt (the guide), GET /api/schema, GET /api/theme?config=<URL-encoded JSON> or POST /api/theme.";

const answer = (status: number, value: unknown): Answer => ({ status, type: JSON_TYPE, body: JSON.stringify(value) });
const fail = (status: number, message: string) => answer(status, { ok: false, message });

/** The steps of each palette in light and dark mode, as sRGB hex. */
const palettesOf = (result: PaletteResult) =>
  result.palettes.map((palette) => {
    const dark = palette.scales.dark?.srgb ?? [];
    const steps = (palette.scales.light?.srgb ?? []).map((step, i) => ({ step: i + 1, category: step.category, light: step.color, dark: dark[i]?.color }));
    return { name: palette.name, source: palette.source, steps };
  });

/** The problems of the app, as a list. A fix has its label and its patches. */
const problemsList = (config: Config, result: PaletteResult, mode: Mode) =>
  Object.entries(problemsOf(config, result, mode)).flatMap(([palette, problems]) =>
    problems.map(({ message, step, fixes }) => ({ palette, message, step, fixes: fixes.map(({ label, fix }) => ({ label, patches: fix.patches })) })),
  );

/** A # that is not encoded starts the fragment of a link, so the server gets only a part of the config. */
const ENCODE_HINT = " Encode the config with encodeURIComponent: a # or & that is not encoded cuts the config.";

function theme(text: string | null, query: URLSearchParams, host: string, isGet: boolean): Answer {
  if (text === null || text === "") return fail(400, isGet ? "Give the config in the config parameter: /api/theme?config=<URL-encoded JSON>." : "Send the config as JSON in the body.");
  if (text.length > MAX_JSON_LENGTH) return fail(413, `The config is too long. Use ${MAX_JSON_LENGTH} characters or fewer.`);
  const format = query.get("format") ?? undefined;
  if (format !== undefined && !["css", "tailwind", "shadcn", "json"].includes(format)) return fail(400, "Use format=css, tailwind, shadcn or json.");
  const mode = query.get("mode") ?? "light";
  if (mode !== "light" && mode !== "dark") return fail(400, "Use mode=light or dark.");
  const read = readConfigJson(text);
  if (!read.ok) return fail(400, isGet && read.message.startsWith("The config is not valid JSON") ? read.message + ENCODE_HINT : read.message);
  const config = read.config;
  // The same run as in the worker of the app: an engine error becomes a message.
  const run = handleRequest({ id: 0, config });
  if (!run.ok) return fail(400, run.error);
  const result = run.result;
  const roles = decodeRoles(query.get("roles") ?? undefined);
  const chosen = exportRoles(selectRoles(result, roles));
  if (format === "json") return { status: 200, type: JSON_TYPE, body: toJson(config) };
  if (format === "css") return { status: 200, type: CSS_TYPE, body: toCss(result) };
  if (format === "tailwind") return { status: 200, type: CSS_TYPE, body: toTailwind(result) };
  if (format === "shadcn") {
    try {
      return { status: 200, type: CSS_TYPE, body: toShadcn(result, chosen) };
    } catch (error) {
      return fail(400, (error as Error).message);
    }
  }
  const link = new URL(`http://${host}/`);
  link.searchParams.set("c", encodeConfig(config));
  const r = encodeRoles(roles);
  if (r !== undefined) link.searchParams.set("r", r);
  return answer(200, { ok: true, link: link.href, palettes: palettesOf(result), problems: problemsList(config, result, mode), roles: chosen });
}

/**
 * Answers a request to the API. Undefined: the path is not for the API.
 * `url` is the path and the query of the request; `host` is its Host header.
 */
export function respond(method: string, url: string, body: string | undefined, host: string): Answer | undefined {
  if (!isAgentPath(url)) return undefined;
  const { pathname, searchParams } = new URL(url, "http://localhost");
  if (pathname === "/llms.txt") {
    if (method !== "GET" && method !== "HEAD") return fail(405, "Use GET.");
    return { status: 200, type: "text/plain; charset=utf-8", body: method === "HEAD" ? "" : guide(`http://${host}`) };
  }
  if (pathname === "/api/schema") return method === "GET" ? answer(200, configSchema) : fail(405, "Use GET.");
  if (pathname !== "/api/theme") return fail(404, `This path is not known. ${PATHS}`);
  if (method === "GET") return theme(searchParams.get("config"), searchParams, host, true);
  if (method === "POST") return theme(body ?? null, searchParams, host, false);
  return fail(405, "Use GET or POST.");
}
