import { applyFix, categorical, configSchema, contrast, definePalette, neutral, radixCategories, semantics, toCss, toJson, toShadcn, toTailwind, type Config } from "@color/engine";
import Color from "colorjs.io";
import { describe, expect, test } from "vitest";
import { isAgentPath } from "../src/lib/agent-paths.ts";
import { respond, type Run } from "../src/lib/api.ts";
import { defaultConfig, LADDER_STEPS, MAX_COLORS, MAX_LIMITS, MAX_PALETTES, MAX_STEPS } from "../src/lib/defaults.ts";
import { handleRequest } from "../src/lib/engine-protocol.ts";
import { TIME_LIMIT_MS } from "../src/lib/engine-thread.ts";
import { exportRoles, selectRoles } from "../src/lib/roles.ts";
import { linesOf, problemsOf } from "../src/lib/table.ts";
import { decodeConfig, decodeRoles, readConfigJson } from "../src/lib/url.ts";

const ORIGIN = "http://localhost:5187";
/** The engine in the process of the test. The servers run it in a worker thread with a time limit (engine-thread.test.ts). */
const here: Run = async (request) => ({ kind: "done", value: handleRequest(request) });
/** A run that must not happen: the cheap limits stop a config before the engine. */
const never: Run = () => {
  throw new Error("The engine must not run.");
};
const call = async (method: string, path: string, body?: string, run = here) => (await respond(method, path, body, ORIGIN, run))!;
const get = (path: string, run?: Run) => call("GET", path, undefined, run);
const theme = (config: unknown, more = "", run?: Run) => get(`/api/theme?config=${encodeURIComponent(JSON.stringify(config))}${more}`, run);
const json = (answer: { body: string }) => JSON.parse(answer.body);

const small: Config = { palettes: { brand: { color: "#3d63dd" }, neutral: neutral.tinted("brand"), negative: semantics.classic().negative, chart: categorical(5) } };
// Step 11 of brand is set by hand, with too little contrast on the white page.
const override: Config = { palettes: { brand: { color: "#3d63dd", overrides: { light: { "11": "#6f8ae8" } } }, neutral: neutral.tinted("brand") } };

// The engine runs once for the default config, for the tests of the answer.
const defaultAnswer = await theme(defaultConfig);

describe("GET /api/theme", () => {
  const answer = defaultAnswer;
  const body = json(answer);

  test("a good config gives the link, the palettes and no problems", () => {
    expect(answer.status).toBe(200);
    expect(answer.type).toBe("application/json; charset=utf-8");
    expect(body.ok).toBe(true);
    expect(body.problems).toEqual([]);
    expect(body.palettes.map((p: { name: string }) => p.name)).toEqual([
      "brand",
      "neutral",
      "negative",
      "warning",
      "positive",
      "info",
      "distinct-1",
      "distinct-2",
      "distinct-3",
      "distinct-4",
      "distinct-5",
    ]);
  });

  test("behind a proxy with HTTPS, the link has https", async () => {
    const answer = await respond("GET", `/api/theme?config=${encodeURIComponent(JSON.stringify(small))}`, undefined, "https://color.example.com", here);
    expect(json(answer!).link).toMatch(/^https:\/\/color\.example\.com\/\?c=v1\./);
  });

  test("the link opens the app with the config, on the host of the request", () => {
    const link = new URL(body.link);
    expect(link.origin).toBe(ORIGIN);
    expect(link.pathname).toBe("/");
    expect(decodeConfig(link.searchParams.get("c")!)).toEqual({ ok: true, config: defaultConfig });
    expect(link.searchParams.has("r")).toBe(false);
  });

  test("each palette has the OKLCH values of its solid step, to change one value of a color", () => {
    const brand = body.palettes.find((p: { name: string }) => p.name === "brand");
    expect(brand.solid).toEqual({ l: expect.any(Number), c: expect.any(Number), h: expect.any(Number) });
    expect(brand.solid.h).toBeCloseTo(266.8, 0);
  });

  test("each palette has its source, the step numbers of each category, and its steps in light and dark as hex", () => {
    const result = definePalette(defaultConfig);
    const brand = body.palettes[0];
    expect(Object.keys(brand)).toEqual(["name", "source", "solid", "categories", "light", "dark", "contrast"]);
    expect(brand.source).toBe("brand");
    expect(brand.categories).toEqual({ background: [1, 2], component: [3, 4, 5], border: [6, 7, 8], solid: [9, 10], text: [11, 12] });
    expect(brand.light).toEqual(result.palettes[0]!.scales.light!.srgb.map((s) => s.color));
    expect(brand.dark).toEqual(result.palettes[0]!.scales.dark!.srgb.map((s) => s.color));
    expect(brand.light[8]).toBe("#3d63dd");
    const chart = body.palettes[6];
    expect(chart).toMatchObject({ name: "distinct-1", source: "distinct", categories: { solid: [1], text: [2] } });
    for (const palette of body.palettes) for (const hex of [...palette.light, ...palette.dark]) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  test("the contrast of each step with a limit against the page is the label of the table, in light and dark", () => {
    const result = definePalette(defaultConfig);
    for (const mode of ["light", "dark"] as const) {
      const table = linesOf(defaultConfig, result, mode, "srgb").map((line) =>
        Object.fromEntries(line.slots.flat().flatMap((cell) => (cell?.label === undefined ? [] : [[String(cell.number), cell.label]]))),
      );
      expect(body.palettes.map((p: { contrast: Record<string, unknown> }) => p.contrast[mode])).toEqual(table);
    }
    expect(body.palettes[0].contrast.light).toEqual({ "11": expect.stringMatching(/^\d+\.\d$/), "12": expect.stringMatching(/^\d+\.\d$/) });
  });

  test("an APCA limit gives an Lc value", async () => {
    const apca: Config = { palettes: { brand: { color: "#3d63dd" } }, categories: { ...radixCategories, text: { ...radixCategories.text!, limits: [{ against: "page", min: 75, model: "apca" }] } } };
    expect(json(await theme(apca)).palettes[0].contrast.dark).toEqual({ "11": expect.stringMatching(/^Lc \d+$/), "12": expect.stringMatching(/^Lc \d+$/) });
  });

  test("the answer names the palette of each shadcn/ui role", () => {
    expect(body.roles).toEqual({ primary: "brand", neutral: "neutral", destructive: "negative", charts: ["distinct-1", "distinct-2", "distinct-3", "distinct-4", "distinct-5"] });
  });

  test("chosen roles go into the link and into the answer", async () => {
    const chosen = json(await theme(small, "&roles=primary.neutral"));
    expect(chosen.roles.primary).toBe("neutral");
    expect(decodeRoles(new URL(chosen.link).searchParams.get("r")!)).toEqual({ primary: "neutral" });
  });
});

describe("problems", () => {
  test("the problems are those of the app, with the same text; each fix has its label and the config after the fix", async () => {
    const body = json(await theme(override));
    const app = problemsOf(override, definePalette(override), "light");
    expect(body.problems).toEqual(
      Object.entries(app).flatMap(([palette, problems]) =>
        problems.map(({ message, step, fixes }) => ({ palette, message, step, fixes: fixes.map(({ label, fix }) => ({ label, config: applyFix(override, fix) })) })),
      ),
    );
    expect(body.problems[0]).toMatchObject({ palette: "brand", message: "Step 11: 3.2:1, needs 4.5:1", step: 11 });
    expect(body.problems[0].fixes.map((f: { label: string }) => f.label)).toEqual(["Adjust step", "Accept 3.2:1"]);
  });

  test("the config of a fix solves the problem", async () => {
    const [adjust] = json(await theme(override)).problems[0].fixes;
    expect(json(await theme(adjust.config)).problems).toEqual([]);
  });

  test("the config of an Accept fix keeps the default categories when the config has none", async () => {
    const accept = json(await theme(override)).problems[0].fixes[1].config;
    expect(Object.keys(accept.categories)).toEqual(Object.keys(radixCategories));
    expect(accept.categories.text.limits).toEqual([{ against: "page", min: expect.closeTo(3.2, 0) }]);
    expect(json(await theme(accept)).problems).toEqual([]);
  });

  test("mode=dark gives the text of the app in dark mode", async () => {
    const body = json(await theme(override, "&mode=dark"));
    expect(body.problems[0].message).toBe("Light mode, step 11: 3.2:1, needs 4.5:1");
  });

  test("two colors that look the same", async () => {
    const near: Config = { palettes: { brand: { color: "#3d63dd" }, info: { hue: { rule: "fix", value: 262 } } } };
    const [problem] = json(await theme(near)).problems;
    expect(problem).toMatchObject({ palette: "info", message: "Looks like brand." });
    expect(problem.fixes.map((f: { label: string }) => f.label)).toEqual(["Adjust color", "Accept the difference"]);
  });
});

describe("POST /api/theme", () => {
  test("the config is the body; the answer is the same as for GET", async () => {
    const post = await call("POST", "/api/theme?roles=primary.neutral", JSON.stringify(override));
    expect(post).toEqual(await theme(override, "&roles=primary.neutral"));
  });

  test("a solid target on light text: the solid steps pass with white text, their contrast is with white text, and shadcn/ui puts white on primary", async () => {
    const config: Config = {
      ...small,
      palettes: { ...small.palettes, brand: { color: "#f76b15", adjust: true } },
      categories: { ...radixCategories, solid: { ...radixCategories.solid!, limits: [{ against: "light text", min: 4.5 }] } },
    };
    const body = json(await call("POST", "/api/theme", JSON.stringify(config)));
    const brand = body.palettes[0];
    for (const mode of ["light", "dark"] as const) {
      for (const n of [9, 10]) {
        expect(contrast(new Color("#ffffff"), new Color(brand[mode][n - 1]), "wcag")).toBeGreaterThanOrEqual(4.5);
        expect(Number(brand.contrast[mode][String(n)])).toBeGreaterThanOrEqual(4.5);
      }
    }
    // The other palettes keep their solid step: they have problems.
    expect(body.problems.filter((p: { palette: string }) => p.palette === "brand")).toEqual([]);
    const css = (await call("POST", "/api/theme?format=shadcn", JSON.stringify(config))).body;
    expect([...css.matchAll(/--primary-foreground: ([^;]+);/g)].map((m) => m[1])).toEqual(["#ffffff", "#ffffff", "color(display-p3 1 1 1)", "color(display-p3 1 1 1)"]);
  });

  test("an empty body gives a message", async () => {
    const answer = await call("POST", "/api/theme", "");
    expect(answer.status).toBe(400);
    expect(json(answer)).toEqual({ ok: false, message: expect.stringContaining("Send the config as JSON") });
  });
});

describe("formats", () => {
  const result = definePalette(small);
  test.each([
    ["css", "text/css; charset=utf-8", toCss(result)],
    ["tailwind", "text/css; charset=utf-8", toTailwind(result)],
    ["shadcn", "text/css; charset=utf-8", toShadcn(result, exportRoles(selectRoles(result)))],
    ["json", "application/json; charset=utf-8", toJson(small)],
  ])("format=%s gives the export of the app", async (format, type, text) => {
    expect(await theme(small, `&format=${format}`)).toEqual({ status: 200, type, body: text });
  });

  test("format=shadcn uses the chosen roles", async () => {
    expect((await theme(small, "&format=shadcn&roles=primary.neutral")).body).toBe(toShadcn(result, exportRoles(selectRoles(result, { primary: "neutral" }))));
  });

  test("format=shadcn without a palette for a role gives the message of the export", async () => {
    const answer = await theme({ palettes: { brand: { color: "#3d63dd" } } }, "&format=shadcn");
    expect(answer.status).toBe(400);
    expect(json(answer)).toEqual({ ok: false, message: expect.stringContaining("needs a destructive palette") });
  });
});

describe("errors", () => {
  test.each([
    ["no config", "/api/theme", "Give the config in the config parameter"],
    ["bad JSON", "/api/theme?config=%7Bpalettes", "The config is not valid JSON"],
    ["an unknown format", `/api/theme?config=${encodeURIComponent(JSON.stringify(small))}&format=scss`, "Use format=css, tailwind, shadcn or json"],
    ["an unknown mode", `/api/theme?config=${encodeURIComponent(JSON.stringify(small))}&mode=dim`, "Use mode=light or dark"],
  ])("%s: 400 with a message", async (_, path, message) => {
    const answer = await get(path);
    expect(answer.status).toBe(400);
    expect(answer.type).toBe("application/json; charset=utf-8");
    expect(json(answer)).toEqual({ ok: false, message: expect.stringContaining(message) });
  });

  test("a GET config with a # that is not encoded: the message says to encode it", async () => {
    const answer = await get('/api/theme?config={"palettes":{"brand":{"color":"#3d63dd"}}}');
    expect(json(answer).message).toMatch(/not valid JSON.*encodeURIComponent/);
  });

  test("a config that is not valid: 400 with the message of the engine", async () => {
    const answer = await theme({ palettes: { "1st": {} } });
    expect(answer.status).toBe(400);
    expect(json(answer).message).toContain('the name "1st" must start with a letter');
  });

  test("categories that the app cannot use: 400 with the message of the link check", async () => {
    const answer = await theme({ categories: { text: { range: [12, 11], main: 11 } }, palettes: { brand: { color: "#3d63dd" } } });
    expect(json(answer)).toEqual({ ok: false, message: 'Category "text" must have range start <= main <= range end' });
  });

  test("a category named page: 400 with a message that says what to do", async () => {
    const answer = await theme({ categories: { ...radixCategories, page: { range: [1, 2], main: 1 } }, palettes: { brand: { color: "#3d63dd" } } });
    expect(answer.status).toBe(400);
    expect(json(answer)).toEqual({
      ok: false,
      message: 'Use a different name for the category "page". The names "page", "light text" and "dark text" are for limits.',
    });
  });

  test("a config that the engine cannot calculate: 400 with the message of the engine", async () => {
    const answer = await theme({ palettes: { a: { hue: { rule: "relate", palette: "b" } }, b: { hue: { rule: "relate", palette: "a" } } } });
    expect(answer.status).toBe(400);
    expect(json(answer).message).toMatch(/cycle/i);
  });

  test("a config that is too long: 400 with the message of the link check", async () => {
    const long = JSON.stringify({ palettes: { brand: { color: "#3d63dd" } }, $schema: "x".repeat(20_000) });
    const message = readConfigJson(long);
    expect(message).toEqual({ ok: false, message: expect.stringContaining("20000") });
    const answer = await call("POST", "/api/theme", long);
    expect(answer.status).toBe(400);
    expect(json(answer)).toEqual(message);
    expect(await get(`/api/theme?config=${encodeURIComponent(long)}`)).toEqual(answer);
  });

  test("a count above the limit of the app: 400 with the limit, and the engine does not run", async () => {
    const answer = await theme({ palettes: { brand: { color: "#3d63dd" }, chart: categorical(MAX_COLORS + 1) } });
    expect(answer.status).toBe(400);
    expect(json(answer)).toEqual({ ok: false, message: `The count of "chart" is ${MAX_COLORS + 1}. Use a count of ${MAX_COLORS} or less.` });
  });

  // These configs stopped the server for seconds or for good when the engine ran in its process. The cheap limits
  // stop them before the engine thread gets them.
  test.each([
    ["too many steps in a category", { shape: { background: 1_000_000_000 }, palettes: { brand: { color: "#3d63dd" } } }, `The shape gives background 1000000000 steps. Use ${MAX_STEPS} steps or fewer in a category.`],
    ["too many steps in the shape of a palette", { palettes: { brand: { color: "#3d63dd", shape: { text: 30_000 } } } }, `The shape of "brand" gives text 30000 steps. Use ${MAX_STEPS} steps or fewer in a category.`],
    ["too many palettes", { palettes: Object.fromEntries(Array.from({ length: MAX_PALETTES + 1 }, (_, i) => [`p${i}`, { hue: { rule: "spread" } }])) }, `The config makes ${MAX_PALETTES + 1} palettes. Use ${MAX_PALETTES} or fewer (a count of n makes n palettes).`],
    ["too many palettes with counts", { palettes: { a: categorical(12), b: categorical(12), c: { color: "#3d63dd" } } }, `The config makes 25 palettes. Use ${MAX_PALETTES} or fewer (a count of n makes n palettes).`],
    ["too many categories", { categories: Object.fromEntries(Array.from({ length: LADDER_STEPS + 1 }, (_, i) => [`c${i}`, { range: [1, 1], main: 1 }])), palettes: { brand: { color: "#3d63dd" } } }, `The config has ${LADDER_STEPS + 1} categories. Use ${LADDER_STEPS} or fewer.`],
    ["too many contrast limits in a category", { categories: { ...radixCategories, text: { ...radixCategories.text!, limits: Array(500).fill({ against: "page", min: 21 }) } }, palettes: { brand: { color: "#3d63dd" } } }, `Category "text" has 500 contrast limits. Use ${MAX_LIMITS} or fewer.`],
  ])("%s: 400 with the limit, and the engine does not run", async (_, config, message) => {
    const answer = await theme(config, "", never);
    expect(answer.status).toBe(400);
    expect(json(answer)).toEqual({ ok: false, message });
  });

  test("the limits are good", async () => {
    expect((await theme({ palettes: { a: categorical(12), b: categorical(11), c: { color: "#3d63dd", shape: { text: MAX_STEPS } } } })).status).toBe(200);
    const limits = Array(MAX_LIMITS).fill({ against: "page", min: 4.5 });
    expect((await theme({ categories: { ...radixCategories, text: { ...radixCategories.text!, limits } }, palettes: { brand: { color: "#3d63dd" } } })).status).toBe(200);
  });

  test("a config that the engine thread stops after the time limit: 400 with a message", async () => {
    const answer = await theme(small, "", async () => ({ kind: "time" }));
    expect(answer.status).toBe(400);
    expect(json(answer)).toEqual({ ok: false, message: `The config takes more than ${TIME_LIMIT_MS / 1000} s to calculate. Use fewer palettes, steps or contrast limits.` });
  });

  test("a full queue of the engine thread: 503 with a message", async () => {
    const answer = await theme(small, "", async () => ({ kind: "busy" }));
    expect(answer.status).toBe(503);
    expect(json(answer)).toEqual({ ok: false, message: "The server calculates other configs. Send the request again after some seconds." });
  });

  test("a color that is not a color: a message with an example", async () => {
    expect(json(await theme({ palettes: { brand: { color: "red-ish" } } }))).toEqual({ ok: false, message: '"red-ish" is not a color. Use a CSS color, for example #0f766e.' });
  });

  test("a role with a palette that is not there: 400 with the names of the palettes", async () => {
    const answer = await theme(small, "&roles=primary.zzz");
    expect(answer.status).toBe(400);
    expect(json(answer)).toEqual({ ok: false, message: 'The roles name "zzz", but the theme has no palette "zzz" with steps. Use brand, neutral, negative, chart-1, chart-2, chart-3, chart-4 or chart-5.' });
  });

  test("the shadcn/ui export without 5 chart palettes: a message for JSON", async () => {
    const answer = await theme({ palettes: { brand: { color: "#3d63dd" }, neutral: neutral.tinted("brand"), negative: semantics.classic().negative } }, "&format=shadcn");
    expect(json(answer)).toEqual({ ok: false, message: 'The shadcn theme needs 5 chart palettes and has 0. Add a palette with "count": 5, or name 5 palettes in roles=charts.a.b.c.d.e.' });
  });

  test.each([
    ["neutral", { palettes: { brand: { color: "#3d63dd" }, negative: semantics.classic().negative, chart: categorical(5) } }, `The shadcn theme needs a neutral palette. Add a gray palette, for example "neutral": ${JSON.stringify(neutral.tinted("brand"))}, or use roles=neutral.<name>.`],
    ["destructive", { palettes: { brand: { color: "#3d63dd" }, neutral: neutral.tinted("brand"), chart: categorical(5) } }, "The shadcn theme needs a destructive palette. Add a palette named destructive, negative, danger, error, or use roles=destructive.<name>."],
    ["primary", { palettes: { neutral: neutral.pure(), destructive: { color: "#e5484d" }, chart: categorical(5) } }, "The shadcn theme needs a primary palette. Add a color palette, or use roles=primary.<name>."],
  ])("the shadcn/ui export without a %s palette: a message for JSON", async (_, config, message) => {
    expect(json(await theme(config, "&format=shadcn"))).toEqual({ ok: false, message });
  });

  test("the gray of the message follows the first palette without a count, or is a pure gray", async () => {
    const counted = { palettes: { chart: categorical(5), primary: { color: "#3d63dd" }, negative: semantics.classic().negative } };
    expect(json(await theme(counted, "&format=shadcn")).message).toContain(JSON.stringify(neutral.tinted("primary")));
    // Only palettes with a count (the primary role named by hand): a pure gray.
    const charts = { palettes: { a: categorical(5), b: categorical(5) } };
    const message = json(await theme(charts, "&format=shadcn&roles=primary.b-1_destructive.b-2")).message;
    expect(message).toContain(JSON.stringify(neutral.pure()));
  });

  test("a role with a palette that has no steps: 400, because the app uses the default then", async () => {
    const empty = { color: "#e5484d", shape: { background: 0, component: 0, border: 0, solid: 0, text: 0 } };
    const answer = await theme({ ...small, palettes: { ...small.palettes, empty } }, "&roles=primary.empty");
    expect(answer.status).toBe(400);
    expect(json(answer).message).toMatch(/^The roles name "empty", but the theme has no palette "empty" with steps\. Use brand, /);
    expect(json(answer).message).not.toContain("empty,");
  });

  test("a role when no palette has steps: no empty list in the message", async () => {
    const empty = { color: "#e5484d", shape: { background: 0, component: 0, border: 0, solid: 0, text: 0 } };
    const answer = await theme({ palettes: { empty } }, "&roles=primary.empty");
    expect(json(answer)).toEqual({ ok: false, message: 'The roles name "empty", but the theme has no palette "empty" with steps. No palette has steps.' });
  });

  test("a thread that fails: respond rejects, and the server gives a JSON 500 (src/server/app.ts)", async () => {
    const broken: Run = () => Promise.reject(new Error("The engine thread stopped."));
    await expect(theme(small, "", broken)).rejects.toThrow("The engine thread stopped.");
  });

  test("a count at the limit of the app is good", async () => {
    expect((await theme({ palettes: { chart: categorical(MAX_COLORS) } })).status).toBe(200);
  });

  test("another method: 405", async () => {
    expect((await call("DELETE", "/api/theme")).status).toBe(405);
  });

  test("an unknown API path: 404 with the paths that are there", async () => {
    const answer = await get("/api/colors");
    expect(answer.status).toBe(404);
    expect(json(answer).message).toContain("/llms.txt");
  });
});

test("GET /api/schema gives the JSON schema of the config", async () => {
  const answer = await get("/api/schema");
  expect(answer.status).toBe(200);
  expect(JSON.parse(answer.body)).toEqual(configSchema);
});

describe("paths", () => {
  test.each(["/llms.txt", "/llms.txt?x=1", "/api", "/api/", "/api/theme?config=x", "/api/schema"])("%s is for the guide or the API", async (path) => {
    expect(isAgentPath(path)).toBe(true);
    expect(await respond("GET", path, undefined, ORIGIN, here)).toBeDefined();
  });

  test.each(["/", "/?c=v1.x", "/src/main.tsx", "/apis", "/api.ts", "/llms.txt/x", "/x/llms.txt"])("%s is not for the guide or the API", async (path) => {
    expect(isAgentPath(path)).toBe(false);
    expect(await respond("GET", path, undefined, ORIGIN, here)).toBeUndefined();
  });

  test("the guide with a query is the guide", async () => {
    expect(await call("GET", "/llms.txt?x=1")).toEqual(await call("GET", "/llms.txt"));
  });

  test("HEAD /llms.txt gives the status and the type of the guide, with no body", async () => {
    expect(await call("HEAD", "/llms.txt")).toEqual({ status: 200, type: "text/plain; charset=utf-8", body: "" });
  });

  test("another method on the guide: 405", async () => {
    expect((await call("POST", "/llms.txt", "x")).status).toBe(405);
  });
});
