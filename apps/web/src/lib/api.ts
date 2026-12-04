import { applyFix, configSchema, neutral, type Config, type Mode, type PaletteResult } from "@color/engine";
import { isAgentPath } from "./agent-paths.ts";
import type { EngineRequest, EngineResponse } from "./engine-protocol.ts";
import { TIME_LIMIT_MS, type Outcome } from "./engine-thread.ts";
import { guide } from "./guide.ts";
import { exportCode, exportFormats, exportRoles, rolePalettes, selectRoles, singleRoles } from "./roles.ts";
import { palettesOf, problemsOf } from "./table.ts";
import { decodeRoles, encodeConfig, encodeRoles, limitProblem, readConfigJson } from "./url.ts";

// The local API for agents. The server app (src/server/app.ts) sends its requests here, in production and in the dev server.
// It only calculates: it does not write files and does not change an open app.

/** The longest body of a request. The server stops to read a body after it. */
export { MAX_JSON_LENGTH } from "./url.ts";

/**
 * Runs the engine for a config, with `handleRequest` of the worker of the app. The servers run it in a worker thread
 * with a time limit and a queue (engine-thread.ts), so that no config stops the server; the tests run it in their process.
 */
export type Run = (request: EngineRequest) => Promise<Outcome<EngineResponse>>;

export interface Answer {
  readonly status: number;
  readonly type: string;
  readonly body: string;
}

const JSON_TYPE = "application/json; charset=utf-8";
const PATHS = "Use GET /llms.txt (the guide), GET /api/schema, GET /api/theme?config=<URL-encoded JSON> or POST /api/theme.";

/** "a, b or c". */
const orList = (items: readonly string[]) => items.join(", ").replace(/, (?=[^,]*$)/, " or ");

const answer = (status: number, value: unknown): Answer => ({ status, type: JSON_TYPE, body: JSON.stringify(value) });
const fail = (status: number, message: string) => answer(status, { ok: false, message });

/** Messages of the engine that name a JavaScript function or a library, in words for a JSON config. */
function forJson(message: string, config: Config): string {
  const color = /^Could not parse (.+) as a color/.exec(message);
  if (color) return `"${color[1]}" is not a color. Use a CSS color, for example #0f766e.`;
  const charts = /^(The shadcn theme needs 5 chart palettes and has \d+): add categorical\(5\), or name 5 in the roles$/.exec(message);
  if (charts) return `${charts[1]}. Add a palette with "count": 5, or name 5 palettes in roles=charts.a.b.c.d.e.`;
  const role = /^(The shadcn theme needs a (\w+) palette): (.+), or name one in the roles$/.exec(message);
  if (role) {
    const [, needs, name, hint] = role;
    // The gray follows the first palette without a count (a palette with a count cannot be followed), so that the
    // example works when the agent copies it. Without such a palette, a pure gray.
    const first = Object.entries(config.palettes).find(([, palette]) => palette.count === undefined)?.[0];
    const gray = first === undefined ? neutral.pure() : neutral.tinted(first);
    const add = name === "neutral" ? `add a gray palette, for example "neutral": ${JSON.stringify(gray)}` : hint!;
    return `${needs}. ${add[0]!.toUpperCase()}${add.slice(1)}, or use roles=${name}.<name>.`;
  }
  return message;
}

/** The problems of the app, as a list. A fix has its label and the full config after the fix, as the app makes it. */
const problemsList = (config: Config, result: PaletteResult, mode: Mode) =>
  Object.entries(problemsOf(config, result, mode)).flatMap(([palette, problems]) =>
    problems.map(({ message, step, fixes }) => ({ palette, message, step, fixes: fixes.map(({ label, fix }) => ({ label, config: applyFix(config, fix) })) })),
  );

/** A # that is not encoded starts the fragment of a link, so the server gets only a part of the config. */
const ENCODE_HINT = " Encode the config with encodeURIComponent: a # or & that is not encoded cuts the config.";

async function theme(text: string | null, query: URLSearchParams, origin: string, isGet: boolean, runEngine: Run): Promise<Answer> {
  if (text === null || text === "") return fail(400, isGet ? "Give the config in the config parameter: /api/theme?config=<URL-encoded JSON>." : "Send the config as JSON in the body.");
  const formatId = query.get("format");
  const format = exportFormats.find((f) => f.id === formatId);
  if (formatId !== null && !format) return fail(400, `Use format=${orList(exportFormats.map((f) => f.id))}.`);
  const mode = query.get("mode") ?? "light";
  if (mode !== "light" && mode !== "dark") return fail(400, "Use mode=light or dark.");
  const read = readConfigJson(text);
  if (!read.ok) return fail(400, isGet && read.message.startsWith("The config is not valid JSON") ? read.message + ENCODE_HINT : read.message);
  const config = read.config;
  const limit = limitProblem(config);
  if (limit) return fail(400, limit);
  // A failure of the thread (not of the config) rejects: the server gives a JSON 500 (src/server/app.ts).
  const outcome = await runEngine({ id: 0, config });
  if (outcome.kind === "time") return fail(400, `The config takes more than ${TIME_LIMIT_MS / 1000} s to calculate. Use fewer palettes, steps or contrast limits.`);
  if (outcome.kind === "busy") return fail(503, "The server calculates other configs. Send the request again after some seconds.");
  // The same run as in the worker of the app: an engine error becomes a message.
  const run = outcome.value;
  if (!run.ok) return fail(400, forJson(run.error, config));
  const result = run.result;
  const roles = decodeRoles(query.get("roles") ?? undefined);
  // The app uses the default for a role whose palette it cannot use (not there, or without steps). An agent must know
  // that its choice did not apply. The same list as the app: `rolePalettes`.
  const names = rolePalettes(result).map((palette) => palette.name);
  const unknown = [...singleRoles.map((role) => roles[role]), ...(roles.charts ?? [])].find((name) => name !== undefined && !names.includes(name));
  if (unknown) return fail(400, `The roles name "${unknown}", but the theme has no palette "${unknown}" with steps. ${names.length > 0 ? `Use ${orList(names)}.` : "No palette has steps."}`);
  if (format) {
    try {
      return { status: 200, type: `${format.type}; charset=utf-8`, body: exportCode(format.id, config, result, roles) };
    } catch (error) {
      return fail(400, forJson((error as Error).message, config));
    }
  }
  const link = new URL(`${origin}/`);
  link.searchParams.set("c", encodeConfig(config));
  const r = encodeRoles(roles);
  if (r !== undefined) link.searchParams.set("r", r);
  return answer(200, { ok: true, link: link.href, palettes: palettesOf(config, result), problems: problemsList(config, result, mode), roles: exportRoles(selectRoles(result, roles)) });
}

/**
 * Answers a request to the API. Undefined: the path is not for the API.
 * `url` is the path and the query of the request; `origin` is its scheme and host (`originOf`); `run` runs the engine.
 */
export async function respond(method: string, url: string, body: string | undefined, origin: string, run: Run): Promise<Answer | undefined> {
  if (!isAgentPath(url)) return undefined;
  const { pathname, searchParams } = new URL(url, "http://localhost");
  if (pathname === "/llms.txt") {
    if (method !== "GET" && method !== "HEAD") return fail(405, "Use GET.");
    return { status: 200, type: "text/plain; charset=utf-8", body: method === "HEAD" ? "" : guide(origin) };
  }
  if (pathname === "/api/schema") return method === "GET" ? answer(200, configSchema) : fail(405, "Use GET.");
  if (pathname !== "/api/theme") return fail(404, `This path is not known. ${PATHS}`);
  if (method === "GET") return theme(searchParams.get("config"), searchParams, origin, true, run);
  if (method === "POST") return theme(body ?? null, searchParams, origin, false, run);
  return fail(405, "Use GET or POST.");
}
