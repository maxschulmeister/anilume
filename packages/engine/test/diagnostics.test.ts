import { radixBase } from "@color/base-radix";
import Color from "colorjs.io";
import { expect, test } from "vitest";
import { applyFix, applyPatch, contrast, definePalette, fix, radixCategories, relate, spread, type Categories, type Config } from "../src/index.ts";
import { diagnosticsOf as of, uncovered } from "./helpers.ts";

// Radix amber: a light solid color, below WCAG 3 on white.
const amberConfig: Config = {
  categories: { ...radixCategories, solid: { range: [9, 10], main: 9, limits: [{ against: "page", min: 3 }] } },
  palettes: { amber: { color: "#ffc53d" } },
};

test("a failed limit on the input color is a warning, and its fix lets the engine adjust the solid step", () => {
  const result = definePalette(amberConfig);
  const [failed] = of(result, "contrast", "amber").filter((d) => d.mode === "light" && d.step === 9);
  expect(failed).toMatchObject({
    severity: "warning",
    gamuts: ["srgb", "p3"],
    fix: { patches: [{ path: ["palettes", "amber", "adjust"], value: true }] },
  });
  expect(result.palettes[0]!.scales.light!.srgb[8]!.color).toBe("#ffc53d");

  const fixed = definePalette(applyFix(amberConfig, failed!.fix));
  expect(of(fixed, "contrast", "amber")).toEqual([]);
  expect(fixed.palettes[0]!.scales.light!.srgb[8]!.contrast.wcag).toBeGreaterThanOrEqual(3);
});

test("strict mode turns failed limits into errors", () => {
  const result = definePalette({ ...amberConfig, strict: true });
  expect(of(result, "contrast", "amber").every((d) => d.severity === "error")).toBe(true);
  expect(of(result, "contrast", "amber").length).toBeGreaterThan(0);
});

test("a corrected step is a warning, and its fix lowers the limit to the ladder contrast", () => {
  // Radix orange: step 11 is WCAG 4.37 on white, below the default text limit of 4.5.
  const config: Config = { palettes: { orange: { color: "#f76a15" } } };
  const result = definePalette(config);
  const step11 = result.palettes[0]!.scales.light!.srgb[10]!;
  expect(step11).toMatchObject({ source: "adjusted" });
  expect(step11.contrast.wcag).toBeGreaterThanOrEqual(4.5);
  // The smallest change: one 8-bit step less would fail.
  expect(step11.contrast.wcag).toBeLessThan(4.56);
  const [adjusted] = of(result, "adjusted", "orange").filter((d) => d.mode === "light" && d.step === 11);
  expect(adjusted!.fix.label).toMatch(/^Lower the limit of "text" against the page to 4\.3/);

  const relaxed = definePalette(applyFix(config, adjusted!.fix));
  expect(relaxed.palettes[0]!.scales.light!.srgb[10]!.source).toBe("ladder");
});

test("a manual override stays when other inputs change", () => {
  const config = (hue: number): Config => ({
    palettes: { brand: { hue: fix(hue), chroma: fix(0.15), overrides: { light: { "12": "#101010" } } } },
  });
  for (const hue of [30, 250]) {
    const steps = definePalette(config(hue)).palettes[0]!.scales.light!.srgb;
    expect(steps[11]).toMatchObject({ color: "#101010", source: "override" });
  }
});

test("the fix of a distance warning lets the engine choose the hue", () => {
  const config: Config = {
    palettes: { red: { hue: fix(25), chroma: fix(0.2), lightness: fix(0.6) }, crimson: { hue: fix(20), chroma: fix(0.2), lightness: fix(0.6) } },
  };
  const [near] = of(definePalette(config), "distance");
  expect(near!.fix.patches).toEqual([{ path: ["palettes", "crimson", "hue"], value: { rule: "spread" } }]);
  expect(of(definePalette(applyFix(config, near!.fix)), "distance")).toEqual([]);
});

test("a distance warning has the distance as a number; a minimum at that value removes the warning", () => {
  const config: Config = {
    palettes: { red: { hue: fix(25), chroma: fix(0.2), lightness: fix(0.6) }, crimson: { hue: fix(20), chroma: fix(0.2), lightness: fix(0.6) } },
  };
  const [near] = of(definePalette(config), "distance");
  expect(near!.distance).toBeGreaterThan(0);
  expect(near!.distance).toBeLessThan(10);
  expect(near!.message).toContain(`distance ${near!.distance!.toFixed(1)}`);
  expect(of(definePalette({ ...config, distance: { minimum: near!.distance! } }), "distance")).toEqual([]);
  expect(of(definePalette(config), "contrast").every((d) => d.distance === undefined)).toBe(true);
});

test("the distance fix changes a color that the engine placed before a color that the user gave", () => {
  // The user gave the accent. The engine placed info, so info can change: first its lightness.
  const config: Config = { distance: { deficiencies: true }, palettes: { accent: { color: "#7c3aed" }, info: { hue: spread([290, 330]) } } };
  const [near] = of(definePalette(config), "distance");
  expect(near!.fix.label).toBe('Let the engine vary the lightness of "info"');
  expect(near!.fix.patches).toMatchObject([{ path: ["palettes", "info", "lightness"], value: { rule: "spread" } }]);
  expect(of(definePalette(applyFix(config, near!.fix)), "distance")).toEqual([]);
});

test("the lightness fix of a single palette stays near its lightness, so a warm color does not become a brown", () => {
  // A yellow brand and the classic warning: the warning is an orange, and it stays one.
  const config: Config = { distance: { deficiencies: true }, palettes: { brand: { color: "#ffd60a" }, warning: { hue: spread([65, 95]) } } };
  const [near] = of(definePalette(config), "distance");
  expect(near!.fix.label).toBe('Let the engine vary the lightness of "warning"');
  const before = definePalette(config).palettes[1]!.solid.l;
  const after = definePalette(applyFix(config, near!.fix)).palettes[1]!.solid.l;
  expect(Math.abs(after - before)).toBeLessThanOrEqual(0.15 + 1e-9);
  expect(after).toBeGreaterThan(0.6);
});

test("the distance fix of a placed palette and a gray also varies the lightness", () => {
  const config: Config = {
    distance: { deficiencies: true },
    palettes: { neutral: { hue: fix(0), chroma: fix(0) }, dull: { hue: spread([0, 20]), chroma: fix(0.05) } },
  };
  const [near] = of(definePalette(config), "distance");
  expect(near!.fix.label).toBe('Let the engine vary the lightness of "dull"');
});

test("the distance fix of two palettes of a count varies the lightness of the count", () => {
  // With color vision deficiencies, hue alone does not keep 8 colors apart.
  const config: Config = { distance: { deficiencies: true }, palettes: { series: { count: 8, hue: spread() } } };
  const near = of(definePalette(config), "distance");
  expect(near.length).toBeGreaterThan(0);
  expect(new Set(near.map((d) => d.fix.label))).toEqual(new Set(['Let the engine vary the lightness of "series"']));
  expect(of(definePalette(applyFix(config, near[0]!.fix)), "distance")).toEqual([]);
});

test("the distance fix frees the palette that others do not follow", () => {
  const config: Config = {
    palettes: { a: { hue: relate("b"), chroma: fix(0.2), lightness: fix(0.6) }, b: { hue: fix(25), chroma: fix(0.2), lightness: fix(0.62) } },
  };
  const [near] = of(definePalette(config), "distance");
  expect(near!.fix.patches[0]!.path).toEqual(["distance", "minimum"]);
  expect(of(definePalette(applyFix(config, near!.fix)), "distance")).toEqual([]);
});

test("the fixes of all diagnostics can be applied one after another", () => {
  const config: Config = {
    categories: { ...radixCategories, solid: { range: [9, 10], main: 9, limits: [{ against: "page", min: 3 }] } },
    palettes: { orange: { color: "#f76a15" }, amber: { color: "#ffc53d", adjust: true } },
  };
  const result = definePalette(config);
  expect(result.diagnostics.length).toBeGreaterThan(2);
  const fixed = result.diagnostics.reduce((c, d) => applyFix(c, d.fix), config);
  expect(definePalette(fixed).diagnostics).toEqual([]);
});

test("applyPatch sets and removes values without changing the input", () => {
  const config: Config = { palettes: { a: { color: "red", overrides: { light: { "1": "#fff" } } } } };
  expect(applyPatch(config, { path: ["palettes", "a", "overrides", "light", "1"], value: undefined })).toEqual({
    palettes: { a: { color: "red", overrides: { light: {} } } },
  });
  expect(applyPatch(config, { path: ["strict"], value: true })).toMatchObject({ strict: true });
  expect(config).toEqual({ palettes: { a: { color: "red", overrides: { light: { "1": "#fff" } } } } });
});

// The step 9 colors of the 29 Radix scales.
const radixSolids = Object.fromEntries(radixBase.scales.map((scale) => [scale.name, scale.light[radixBase.solid.step]!]));

const setups: Record<string, Categories> = {
  "limits on each category": {
    ...radixCategories,
    border: { range: [6, 8], main: 7, limits: [{ against: "page", min: 1.5 }] },
    solid: { range: [9, 10], main: 9, limits: [{ against: "page", min: 3 }] },
    text: {
      range: [11, 12],
      main: 11,
      limits: [
        { against: "page", min: 4.5 },
        { against: "component", min: 60, model: "apca" },
      ],
    },
  },
  "limits between categories": {
    ...radixCategories,
    component: { range: [3, 5], main: 3, limits: [{ against: "text", min: 4.5 }] },
    border: { range: [6, 8], main: 7, limits: [{ against: "page", min: 3 }] },
    text: { range: [11, 12], main: 11, limits: [{ against: "page", min: 7 }] },
  },
};

test.each(Object.entries(setups))("with %s, each declared contrast pair passes or shows in the diagnostics, in both modes and both gamuts", { timeout: 30_000 }, (_, categories) => {
  const palettes = Object.fromEntries(
    Object.entries(radixSolids).map(([name, color], i) => [
      name,
      { color, ...(i % 3 === 0 ? { adjust: true } : {}), ...(i % 5 === 0 ? { overrides: { light: { "12": "#cccccc" } } } : {}) },
    ]),
  );
  const contexts = { light: "#f4f4f5", dark: "#18181b" };
  const result = definePalette({ categories, contexts, palettes });

  let pairs = 0;
  for (const palette of result.palettes) {
    for (const mode of ["light", "dark"] as const) {
      for (const gamut of ["srgb", "p3"] as const) {
        const steps = palette.scales[mode]![gamut];
        steps.forEach((step, i) => {
          const limits = categories[step.category]!.limits ?? [];
          for (const limit of limits) {
            const targets =
              limit.against === "page" ? [contexts[mode]] : steps.filter((s) => s.category === limit.against).map((s) => s.color);
            for (const target of targets) {
              pairs++;
              const value = contrast(new Color(step.color), new Color(target), limit.model ?? "wcag");
              if (value >= limit.min) continue;
              const reported = result.diagnostics.some(
                (d) =>
                  d.code === "contrast" &&
                  d.palettes[0] === palette.name &&
                  d.mode === mode &&
                  d.gamuts!.includes(gamut) &&
                  d.step === i + 1 &&
                  d.limits!.includes(limit),
              );
              expect([palette.name, mode, gamut, i + 1, limit.against, reported]).toEqual([palette.name, mode, gamut, i + 1, limit.against, true]);
            }
          }
        });
      }
    }
  }
  expect(pairs).toBeGreaterThan(1000);
  expect(uncovered(result)).toEqual([]);
  // Some pairs fail on purpose (kept light solids, overrides), so the test covers both outcomes.
  expect(result.diagnostics.filter((d) => d.code === "contrast").length).toBeGreaterThan(0);
});

test("fixes that lower the same limit can be applied one after another", () => {
  // Radix orange and yellow both lower the text limit, to 4.37 and 4.43 on white.
  const config: Config = { palettes: { orange: { color: "#f76a15" }, yellow: { color: "#ffe629" } } };
  const result = definePalette(config);
  const fixed = result.diagnostics.reduce((c, d) => applyFix(c, d.fix), config);
  expect(definePalette(fixed).diagnostics).toEqual([]);
});

test("a moved solid step folds its hover step into one diagnostic, and the fix ends without a cycle", () => {
  const config: Config = {
    categories: { ...radixCategories, solid: { range: [9, 10], main: 9, limits: [{ against: "page", min: 3 }] } },
    palettes: { amber: { color: "#ffc53d", adjust: true } },
  };
  const light = of(definePalette(config), "adjusted", "amber").filter((d) => d.mode === "light");
  expect(light.map((d) => d.step)).toEqual([9]);
  expect(light[0]!.message).toContain("Step 10 moved with it.");
  let current = config;
  for (let round = 0; round < 3; round++) {
    const { diagnostics } = definePalette(current);
    if (diagnostics.length === 0) break;
    current = diagnostics.reduce((c, d) => applyFix(c, d.fix), current);
  }
  expect(definePalette(current).diagnostics).toEqual([]);
});

test("a finding in both gamuts lists every failing limit of either gamut", () => {
  const text = [
    { against: "page", min: 4.5 },
    { against: "page", min: 41.58, model: "apca" },
  ] as const;
  const result = definePalette({
    categories: { ...radixCategories, text: { range: [11, 12], main: 11, limits: text } },
    palettes: { a: { color: "#3d63dd", overrides: { light: { "11": "color(display-p3 0.2 0.8 0.2)" } } } },
  });
  const [failed] = of(result, "contrast", "a").filter((d) => d.mode === "light" && d.step === 11);
  expect(failed!.limits).toHaveLength(2);
});

test("a step can sit between two limits: the search finds the passing range inside the ladder", () => {
  const result = definePalette({
    categories: {
      ...radixCategories,
      border: { range: [6, 8], main: 7, limits: [{ against: "page", min: 2 }, { against: "text", min: 2 }] },
    },
    palettes: { gray: { hue: fix(0), chroma: fix(0) } },
  });
  expect(of(result, "contrast", "gray")).toEqual([]);
});

test("contrast comes before order: a step keeps its limit and the order conflict is reported", () => {
  const result = definePalette({
    categories: {
      ...radixCategories,
      border: { range: [6, 8], main: 7, limits: [{ against: "page", min: 19.5 }] },
      text: { range: [11, 12], main: 11, limits: [{ against: "border", min: 4.5 }] },
    },
    palettes: { gray: { hue: fix(0), chroma: fix(0) } },
  });
  const light = result.palettes[0]!.scales.light!.srgb;
  for (const step of light.filter((s) => s.category === "text")) {
    for (const border of light.filter((s) => s.category === "border")) {
      expect(contrast(new Color(step.color), new Color(border.color), "wcag")).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(of(result, "order", "gray").length).toBeGreaterThan(0);
});

test("two near grays get a fix that lowers the minimum, and a color shorthand gets a free hue", () => {
  const grays = definePalette({ palettes: { a: { hue: fix(0), chroma: fix(0) }, b: { hue: fix(0), chroma: fix(0.005) } } });
  expect(of(grays, "distance")[0]!.fix.patches[0]!.path).toEqual(["distance", "minimum"]);

  const config: Config = { palettes: { red: { color: "#e5484d" }, tomato: { color: "#e54d2e" } } };
  const [near] = of(definePalette(config), "distance");
  expect(near!.fix.label).toBe('Let the engine choose the hue of "tomato"');
  expect(of(definePalette(applyFix(config, near!.fix)), "distance")).toEqual([]);
});

test("the distance fix of a gray and a color lowers the minimum, because no hue change separates them", () => {
  const result = definePalette({
    distance: { minimum: 20 },
    palettes: {
      gray: { hue: fix(0), chroma: fix(0), lightness: fix(0.6) },
      dull: { hue: fix(30), chroma: fix(0.045), lightness: fix(0.6) },
    },
  });
  const [near] = of(result, "distance");
  expect(near!.fix.patches[0]!.path).toEqual(["distance", "minimum"]);
});

test("the label of a shared fix shows the shared value", () => {
  const result = definePalette({ palettes: { orange: { color: "#f76a15" }, yellow: { color: "#ffe629" } } });
  for (const d of of(result, "adjusted")) {
    const value = d.fix.patches[0]!.value as number;
    expect(d.fix.label).toBe(`Lower the limit of "text" against the page to ${value}`);
  }
});

test("each fix removes its own diagnostic, also when the steps that a limit is against moved", () => {
  const config: Config = {
    categories: {
      ...radixCategories,
      component: { range: [3, 5], main: 3, limits: [{ against: "page", min: 3 }] },
      text: { range: [11, 12], main: 11, limits: [{ against: "border", min: 4.5 }] },
    },
    palettes: { gray: { hue: fix(0), chroma: fix(0) } },
  };
  const result = definePalette(config);
  expect(result.diagnostics.length).toBeGreaterThan(0);
  for (const d of result.diagnostics) {
    const after = definePalette(applyFix(config, d.fix)).diagnostics;
    const same = after.filter((a) => a.code === d.code && a.mode === d.mode && a.step === d.step && a.palettes[0] === d.palettes[0]);
    expect([d.message, same]).toEqual([d.message, []]);
  }
});

test("a limit against another category does not push a step past that category", () => {
  const result = definePalette({
    categories: { ...radixCategories, background: { range: [1, 2], main: 1, limits: [{ against: "component", min: 11, model: "apca" }] } },
    palettes: { gray: { hue: fix(0), chroma: fix(0) } },
  });
  const dark = result.palettes[0]!.scales.dark!.srgb;
  const solid = dark.find((s) => s.category === "solid")!.oklch[0];
  for (const step of dark.filter((s) => s.category === "background" || s.category === "component")) {
    expect(step.oklch[0]).toBeLessThan(solid);
  }
});

test("a config made by applying fixes is valid, and its diagnostics all have fixes", () => {
  let config: Config = {
    categories: {
      ...radixCategories,
      background: { range: [1, 2], main: 1, limits: [{ against: "border", min: 1.93 }] },
      component: { range: [3, 5], main: 3, limits: [{ against: "text", min: 1.04 }] },
    },
    contexts: { light: "#f4f4f5", dark: "#18181b" },
    palettes: { p: { color: "#46a758" } },
  };
  for (let round = 0; round < 3; round++) {
    const { diagnostics } = definePalette(config);
    for (const d of diagnostics) expect(d.fix.patches.length).toBeGreaterThan(0);
    config = diagnostics.reduce((c, d) => applyFix(c, d.fix), config);
  }
});

test.each([
  { color: "#8d8d8d", category: "background", against: "component", min: 11, model: "apca" },
  { color: "#bdee63", category: "background", against: "border", min: 2.24, model: "wcag" },
  { color: "#30a46c", category: "background", against: "component", min: 29, model: "apca" },
  { color: "#868e87", category: "background", against: "border", min: 5, model: "wcag" },
  { color: "#3e63dd", category: "background", against: "component", min: 1.2, model: "wcag" },
  { color: "#ab4aba", category: "background", against: "border", min: 4.2, model: "wcag" },
] as const)("with $color and $category against $against at $min, one round of fixes clears the diagnostics", ({ color, category, against, min, model }) => {
  const config: Config = {
    categories: { ...radixCategories, [category]: { ...radixCategories[category]!, limits: [{ against, min, model }] } },
    palettes: { p: { color } },
  };
  const result = definePalette(config);
  expect(uncovered(result)).toEqual([]);
  const fixed = result.diagnostics.reduce((c, d) => applyFix(c, d.fix), config);
  expect(definePalette(fixed).diagnostics).toEqual([]);
});

test.each([
  { color: "#868e87", against: "border", min: 5, model: "wcag" },
  { color: "#ab4aba", against: "border", min: 4.2, model: "wcag" },
  { color: "#30a46c", against: "component", min: 29, model: "apca" },
] as const)("steps held away from the ladder by the limit of $color are reported, and each fix removes its diagnostic", ({ color, against, min, model }) => {
  const config: Config = {
    categories: { ...radixCategories, background: { range: [1, 2], main: 1, limits: [{ against, min, model }] } },
    palettes: { p: { color } },
  };
  const result = definePalette(config);
  expect(uncovered(result)).toEqual([]);
  for (const d of result.diagnostics) {
    const after = definePalette(applyFix(config, d.fix)).diagnostics;
    expect([d.message, after.filter((a) => a.code === d.code && a.mode === d.mode && a.step === d.step)]).toEqual([d.message, []]);
  }
});

test("when no lightness of the solid step reaches its limit, the fix lowers the limit instead of adjusting", () => {
  const config: Config = {
    categories: { ...radixCategories, solid: { range: [9, 10], main: 9, limits: [{ against: "border", min: 60, model: "apca" }] } },
    palettes: { jade: { color: "#29a383" } },
  };
  const [failed] = of(definePalette(config), "contrast", "jade").filter((d) => d.mode === "light" && d.step === 9);
  expect(failed!.fix.label).toMatch(/^Lower the limit of "solid"/);
  const after = definePalette(applyFix(config, failed!.fix)).diagnostics;
  expect(after.filter((d) => d.code === "contrast" && d.mode === "light" && d.step === 9)).toEqual([]);
});

test("the background category can have a limit against the page, and other categories against the background category", () => {
  const result = definePalette({
    categories: {
      ...radixCategories,
      background: { range: [1, 2], main: 1, limits: [{ against: "page", min: 1.02 }] },
      text: { range: [11, 12], main: 11, limits: [{ against: "background", min: 4.5 }] },
    },
    palettes: { gray: { hue: fix(0), chroma: fix(0) } },
  });
  expect(of(result, "contrast")).toEqual([]);
});

test.each([
  { color: "#1e77d7", limits: { background: [{ against: "border", min: 3.52 }], border: [{ against: "text", min: 35, model: "apca" }] } },
  { color: "#283d9b", limits: { background: [{ against: "border", min: 3.52 }], border: [{ against: "text", min: 35, model: "apca" }] } },
  { color: "#8be185", limits: { background: [{ against: "border", min: 63, model: "apca" }], component: [{ against: "border", min: 29, model: "apca" }] } },
  { color: "#8ffba3", limits: { border: [{ against: "page", min: 61, model: "apca" }], solid: [{ against: "border", min: 60, model: "apca" }] } },
  { color: "#c5f27b", limits: { background: [{ against: "border", min: 4.31 }], border: [{ against: "component", min: 55, model: "apca" }] } },
] as const)("with two limits that depend on each other ($color), each fix removes its own diagnostic", { timeout: 30_000 }, ({ color, limits }) => {
  const categories: Record<string, Categories[string]> = { ...radixCategories };
  for (const [name, list] of Object.entries(limits)) categories[name] = { ...categories[name]!, limits: list };
  const config: Config = { categories, palettes: { p: { color } } };
  const result = definePalette(config);
  expect(uncovered(result)).toEqual([]);
  for (const d of result.diagnostics) {
    const after = definePalette(applyFix(config, d.fix)).diagnostics;
    expect([d.message, after.filter((a) => a.code === d.code && a.mode === d.mode && a.step === d.step)]).toEqual([d.message, []]);
  }
});

test("an override whose removal would not help gets a fix that lowers the limit", () => {
  const config: Config = {
    categories: { ...radixCategories, solid: { range: [9, 10], main: 9, limits: [{ against: "page", min: 3 }] } },
    palettes: { amber: { color: "#ffc53d", overrides: { light: { "9": "#ffffff" } } } },
  };
  const [failed] = of(definePalette(config), "contrast", "amber").filter((d) => d.mode === "light" && d.step === 9);
  expect(failed!.fix.label).toMatch(/^Lower the limit of "solid"/);
  const after = definePalette(applyFix(config, failed!.fix)).diagnostics;
  expect(after.filter((d) => d.code === "contrast" && d.mode === "light" && d.step === 9)).toEqual([]);
});

test.each([
  { "4": "#202020" },
  { "4": "#202020", "7": "#303030" },
  { "3": "#404040", "4": "#202020" },
])("with overrides %o that the next steps follow, each fix removes its own diagnostic", (light) => {
  const config: Config = {
    categories: { ...radixCategories, background: { range: [1, 2], main: 1, limits: [{ against: "component", min: 1.8 }] } },
    palettes: { p: { color: "#3d63dd", overrides: { light } } },
  };
  const result = definePalette(config);
  expect(uncovered(result)).toEqual([]);
  for (const d of result.diagnostics) {
    const after = definePalette(applyFix(config, d.fix)).diagnostics;
    expect([d.message, after.filter((a) => a.code === d.code && a.mode === d.mode && a.step === d.step)]).toEqual([d.message, []]);
  }
});
