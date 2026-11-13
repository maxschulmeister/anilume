import Color from "colorjs.io";
import { expect, test } from "vitest";
import { applyPatch, contrast, definePalette, fix, radixCategories, type Config, type PaletteResult } from "../src/index.ts";

const of = (result: PaletteResult, code: string, palette: string) =>
  result.diagnostics.filter((d) => d.code === code && d.palettes.includes(palette));

// Radix amber: a light solid color, below WCAG 3 on white.
const amberConfig: Config = {
  categories: { ...radixCategories, solid: { range: [9, 10], main: 9, limits: [{ against: "background", min: 3 }] } },
  palettes: { amber: { color: "#ffc53d" } },
};

test("a failed limit on the input color is a warning, and its fix lets the engine adjust the solid step", () => {
  const result = definePalette(amberConfig);
  const [failed] = of(result, "contrast", "amber").filter((d) => d.mode === "light" && d.step === 9);
  expect(failed).toMatchObject({ severity: "warning", gamut: "srgb", fix: { patch: { path: ["palettes", "amber", "adjust"], value: true } } });
  expect(result.palettes[0]!.scales.light!.srgb[8]!.color).toBe("#ffc53d");

  const fixed = definePalette(applyPatch(amberConfig, failed!.fix.patch));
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
  const [adjusted] = of(result, "adjusted", "orange").filter((d) => d.mode === "light" && d.gamut === "srgb" && d.step === 11);
  expect(adjusted!.fix.label).toMatch(/^Lower the limit of "text" to 4\.3/);

  const relaxed = definePalette(applyPatch(config, adjusted!.fix.patch));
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
  const [near] = definePalette(config).diagnostics.filter((d) => d.code === "distance");
  expect(near!.fix.patch).toEqual({ path: ["palettes", "crimson", "hue"], value: { rule: "spread" } });
  expect(definePalette(applyPatch(config, near!.fix.patch)).diagnostics.filter((d) => d.code === "distance")).toEqual([]);
});

test("applyPatch sets and removes values without changing the input", () => {
  const config: Config = { palettes: { a: { color: "red", overrides: { light: { "1": "#fff" } } } } };
  expect(applyPatch(config, { path: ["palettes", "a", "overrides", "light", "1"], value: undefined })).toEqual({
    palettes: { a: { color: "red", overrides: { light: {} } } },
  });
  expect(applyPatch(config, { path: ["strict"], value: true })).toMatchObject({ strict: true });
  expect(config).toEqual({ palettes: { a: { color: "red", overrides: { light: { "1": "#fff" } } } } });
});

// The step 9 colors of the 23 Radix color scales and a gray.
const radixSolids = {
  tomato: "#e54d2e", red: "#e5484d", ruby: "#e54666", crimson: "#e93d82", pink: "#d6409f", plum: "#ab4aba",
  purple: "#8e4ec6", violet: "#6e56cf", iris: "#5b5bd6", indigo: "#3e63dd", blue: "#0090ff", cyan: "#00a2c7",
  teal: "#12a594", jade: "#29a383", green: "#30a46c", grass: "#46a758", brown: "#ad7f58", orange: "#f76b15",
  sky: "#7ce2fe", mint: "#86ead4", lime: "#bdee63", yellow: "#ffe629", amber: "#ffc53d", gray: "#8d8d8d",
};

test("each declared contrast pair passes or shows in the diagnostics, in both modes and both gamuts", () => {
  const categories = {
    ...radixCategories,
    border: { range: [6, 8], main: 7, limits: [{ against: "background", min: 1.5 }] },
    solid: { range: [9, 10], main: 9, limits: [{ against: "background", min: 3 }] },
    text: {
      range: [11, 12],
      main: 11,
      limits: [
        { against: "background", min: 4.5 },
        { against: "component", min: 60, model: "apca" },
      ],
    },
  } as const;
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
          const limits = categories[step.category as keyof typeof categories].limits ?? [];
          for (const limit of limits) {
            const targets =
              limit.against === "background" ? [contexts[mode]] : steps.filter((s) => s.category === limit.against).map((s) => s.color);
            for (const target of targets) {
              pairs++;
              const value = contrast(new Color(step.color), new Color(target), limit.model ?? "wcag");
              if (value >= limit.min) continue;
              const reported = result.diagnostics.some(
                (d) => d.code === "contrast" && d.palettes[0] === palette.name && d.mode === mode && d.gamut === gamut && d.step === i + 1,
              );
              expect([palette.name, mode, gamut, i + 1, limit.against, reported]).toEqual([palette.name, mode, gamut, i + 1, limit.against, true]);
            }
          }
        });
      }
    }
  }
  expect(pairs).toBeGreaterThan(1000);
  // Some pairs fail on purpose (kept light solids, overrides), so the test covers both outcomes.
  expect(result.diagnostics.filter((d) => d.code === "contrast").length).toBeGreaterThan(0);
});
