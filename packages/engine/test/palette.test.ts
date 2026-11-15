import { expect, test } from "vitest";
import { diagnosticsOf } from "./helpers.ts";

const near = (result: Parameters<typeof diagnosticsOf>[0]) => diagnosticsOf(result, "distance");
import Color from "colorjs.io";
import { deficiencies, definePalette, fix, relate, simulate, spread, type ReferenceBase } from "../src/index.ts";

const solid = (result: ReturnType<typeof definePalette>, name: string) => {
  const palette = result.palettes.find((p) => p.name === name);
  if (!palette) throw new Error(`No palette ${name}`);
  return palette.solid;
};

test("fix sets hue, chroma and lightness of the solid step", () => {
  const result = definePalette({ palettes: { brand: { hue: fix(264), chroma: fix(0.19), lightness: fix(0.55) } } });
  expect(solid(result, "brand")).toEqual({ l: 0.55, c: 0.19, h: 264 });
});

test("each palette has the radix-12 steps in light and dark, in sRGB and P3", () => {
  const [brand] = definePalette({ palettes: { brand: { color: "#3d63dd" } } }).palettes;
  for (const mode of ["light", "dark"] as const) {
    for (const gamut of ["srgb", "p3"] as const) {
      expect(brand!.scales[mode]![gamut]).toHaveLength(12);
    }
  }
  expect(brand!.scales.light!.srgb[8]!.color).toBe("#3d63dd");
  expect(brand!.kind).toBe("color");
});

test("relate follows another palette with an offset or a factor", () => {
  const result = definePalette({
    palettes: {
      brand: { hue: fix(264), chroma: fix(0.2), lightness: fix(0.55) },
      accent: { hue: relate("brand", { offset: 120 }), chroma: relate("brand", { factor: 0.5 }), lightness: relate("brand") },
      wrap: { hue: relate("accent", { offset: 30 }), chroma: fix(0.1), lightness: fix(0.6) },
    },
  });
  expect(solid(result, "accent")).toEqual({ l: 0.55, c: 0.1, h: 24 });
  expect(solid(result, "wrap").h).toBe(54);
});

test("a changed parent changes its related palettes", () => {
  const config = (hue: number) => ({
    palettes: {
      brand: { hue: fix(hue), chroma: fix(0.2), lightness: fix(0.55) },
      neutral: { hue: relate("brand"), chroma: fix(0.01) },
    },
  });
  expect(solid(definePalette(config(264)), "neutral").h).toBe(264);
  expect(solid(definePalette(config(30)), "neutral").h).toBe(30);
});

test("wrong relations and missing rules are errors", () => {
  expect(() => definePalette({ palettes: { a: { hue: relate("b") }, b: { hue: relate("a") } } })).toThrow("form a cycle");
  expect(() => definePalette({ palettes: { a: { hue: relate("x") } } })).toThrow('relates to an unknown palette "x"');
  expect(() =>
    definePalette({ palettes: { s: { count: 3, hue: spread() }, a: { hue: relate("s") } } }),
  ).toThrow('relates to "s", which has a count');
  expect(() => definePalette({ palettes: { a: { color: "red", hue: fix(1) } } })).toThrow("has a color and rules");
  expect(() => definePalette({ palettes: { a: { chroma: fix(0.1) } } })).toThrow("needs a hue rule or a color");
});

// Two color scales and one gray scale with 3 steps; step 2 is the solid step.
const small: ReferenceBase = {
  name: "small",
  solid: { step: 1, follow: [] },
  background: { light: "#ffffff" },
  scales: [
    { name: "red", kind: "color", light: ["oklch(0.95 0.02 30)", "oklch(0.6 0.2 30)", "oklch(0.3 0.1 30)"] },
    { name: "blue", kind: "color", light: ["oklch(0.95 0.02 250)", "oklch(0.5 0.15 250)", "oklch(0.3 0.1 250)"] },
    { name: "gray", kind: "gray", light: ["oklch(0.97 0 0)", "oklch(0.65 0.01 250)", "oklch(0.25 0 0)"] },
  ],
};
const shape = { all: 3 };
const categories = { all: { range: [1, 3], main: 2 } } as const;

test("without a rule, chroma and lightness take the natural solid of the base at the hue", () => {
  const result = definePalette({ shape, categories, palettes: { blue: { hue: fix(250) }, neutral: { hue: fix(250), chroma: fix(0.01) } } }, { base: small });
  expect(solid(result, "blue")).toEqual({ l: 0.5, c: 0.15, h: 250 });
  // A chroma below 0.04 uses the gray scales, so the natural lightness is the gray solid.
  expect(solid(result, "neutral").l).toBeCloseTo(0.65, 6);
  expect(result.palettes.map((p) => p.kind)).toEqual(["color", "gray"]);
  expect(Object.keys(result.palettes[0]!.scales)).toEqual(["light"]);
});

test("a muted reference color is not the natural color of its hue: between orange and amber the color is vivid", () => {
  // Radix brown (hue 61, chroma 0.08) is the only reference near these hues. Orange and amber have 0.19 and 0.18.
  for (const hue of [55, 60, 65, 70]) {
    expect(solid(definePalette({ palettes: { x: { hue: fix(hue) } } }), "x").c, `hue ${hue}`).toBeGreaterThan(0.15);
  }
});

test("a reference color is muted only between more vivid neighbors on both sides, in any base", () => {
  const scale = (name: string, chroma: number, hue: number) => ({
    name,
    kind: "color" as const,
    light: [`oklch(0.95 0.02 ${hue})`, `oklch(0.6 ${chroma} ${hue})`, `oklch(0.3 0.1 ${hue})`],
  });
  const natural = (scales: ReturnType<typeof scale>[], hue: number) =>
    solid(definePalette({ shape, categories, palettes: { x: { hue: fix(hue) } } }, { base: { ...small, scales: [...scales, small.scales[2]!] } }), "x").c;
  const [orange, brown, amber] = [scale("orange", 0.2, 45), scale("brown", 0.08, 60), scale("amber", 0.2, 80)];
  expect(natural([orange, brown, amber], 60)).toBeGreaterThan(0.15);
  // Three muted colors side by side do not hide each other.
  expect(natural([orange, scale("bronze", 0.06, 50), brown, scale("gold", 0.06, 75), amber], 60)).toBeGreaterThan(0.15);
  // A color with a small gamut is not muted: it has no more vivid neighbor on each side.
  expect(natural([scale("blue", 0.2, 250), scale("sky", 0.1, 218)], 218)).toBeCloseTo(0.1, 6);
  expect(natural([scale("red", 0.2, 25), scale("teal", 0.11, 182), scale("blue", 0.2, 250)], 182)).toBeCloseTo(0.11, 6);
});

const red = { hue: fix(25), chroma: fix(0.2), lightness: fix(0.6) };

test("the palettes of a count are compared with each other, not with a single palette or with another count", () => {
  // Chart colors are used together in a chart. A chart color that is equal to the brand color is not a problem.
  const reds = { ...red, count: 2, hue: spread([24, 26]) };
  const result = definePalette({ palettes: { red, a: reds, b: reds } });
  expect(near(result).map((d) => d.palettes)).toEqual([["a-1", "a-2"], ["b-1", "b-2"]]);
});

test("a count of 1 is a count: its palette is not compared with a single palette", () => {
  const one = definePalette({ palettes: { red, set: { ...red, count: 1, hue: spread([24, 26]) } } });
  expect(near(one)).toEqual([]);
});

test("the palettes of a count spread among themselves: a single palette does not move them, and they do not move it", () => {
  const set = { count: 4, hue: spread(), chroma: fix(0.15), lightness: fix(0.7) };
  const other = { hue: spread([0, 60]), chroma: fix(0.2), lightness: fix(0.6) };
  const hues = (result: ReturnType<typeof definePalette>) => result.palettes.filter((p) => p.source === "set").map((p) => p.solid.h);
  expect(hues(definePalette({ palettes: { red, other, set } }))).toEqual(hues(definePalette({ palettes: { set } })));
  expect(solid(definePalette({ palettes: { red, other, set } }), "other").h).toBeCloseTo(60, 0);
});

test("spread places a value inside its range, as far as possible from the palettes that are used together with it", () => {
  const result = definePalette({ palettes: { red, other: { hue: spread([0, 60]), chroma: fix(0.2), lightness: fix(0.6) } } });
  // The hue farthest from 25 inside 0 to 60 is the far end.
  expect(solid(result, "other").h).toBeCloseTo(60, 0);
});

test("a hue range can wrap past 360", () => {
  const result = definePalette({ palettes: { red, other: { hue: spread([300, 20]), chroma: fix(0.2), lightness: fix(0.6) } } });
  const h = solid(result, "other").h;
  expect(h >= 300 || h <= 20).toBe(true);
});

test("spread also works on lightness", () => {
  const result = definePalette({
    palettes: { a: { hue: fix(250), chroma: fix(0.1), lightness: fix(0.75) }, b: { hue: fix(250), chroma: fix(0.1), lightness: spread([0.3, 0.8]) } },
  });
  expect(solid(result, "b").l).toBeCloseTo(0.3, 2);
});

test("a count makes that many palettes, spread apart", () => {
  const result = definePalette({ palettes: { series: { count: 6, hue: spread(), shape: { solid: 1, text: 1 } } } });
  expect(result.palettes.map((p) => [p.name, p.source])).toEqual(
    [1, 2, 3, 4, 5, 6].map((i) => [`series-${i}`, "series"]),
  );
  expect(result.palettes[0]!.scales.light!.srgb.map((step) => step.category)).toEqual(["solid", "text"]);
  expect(near(result)).toEqual([]);
});

test("the result is repeatable", () => {
  const config = { palettes: { red, a: { hue: spread() }, b: { hue: spread([100, 200]) } } };
  expect(definePalette(config).palettes.map((p) => p.solid)).toEqual(definePalette(config).palettes.map((p) => p.solid));
});

test("with deficiencies, spread keeps palettes apart for protan, deutan and tritan vision too", () => {
  const config = (withDeficiencies: boolean) => ({
    distance: { deficiencies: withDeficiencies },
    palettes: { red, other: { hue: spread([90, 180]), chroma: fix(0.2), lightness: fix(0.6) } },
  });
  const seen = (result: ReturnType<typeof definePalette>) => {
    const [a, b] = result.palettes.map((p) => new Color("oklch", [p.solid.l, p.solid.c, p.solid.h]).to("srgb").toGamut({ method: "css" }));
    return Math.min(...deficiencies.map((d) => simulate(a!, d).deltaE2000(simulate(b!, d))));
  };
  expect(seen(definePalette(config(true)))).toBeGreaterThan(seen(definePalette(config(false))) + 1);
});

test("palettes nearer than the minimum distance get a warning", () => {
  const result = definePalette({ palettes: { red, crimson: { hue: fix(20), chroma: fix(0.2), lightness: fix(0.6) }, blue: { color: "#0090ff" } } });
  expect(near(result)).toHaveLength(1);
  expect(near(result)[0]).toMatchObject({ code: "distance", severity: "warning", palettes: ["red", "crimson"] });
});

test("bad rule values are errors", () => {
  const brand = { hue: fix(264), chroma: fix(0.2), lightness: fix(0.55) };
  expect(() => definePalette({ palettes: { brand, a: { hue: relate("brand", { factor: 2 }) } } })).toThrow(
    'The hue of palette "a" cannot relate with a factor',
  );
  expect(() => definePalette({ palettes: { a: { hue: fix(1), chroma: spread([0.2, 0.1]) } } })).toThrow(
    'The chroma of palette "a": the range must go from low to high',
  );
  expect(() => definePalette({ palettes: { a: { hue: fix(Number.NaN) } } })).toThrow("must be a finite number");
  expect(() => definePalette({ palettes: { a: { count: 3, hue: fix(1) } } })).toThrow("has a count but no spread rule");
});

test("lightness stays between 0 and 1, and a related hue wraps", () => {
  const result = definePalette({
    palettes: {
      brand: { hue: fix(350), chroma: fix(0.2), lightness: fix(0.8) },
      light: { hue: relate("brand", { offset: 30 }), chroma: fix(0.1), lightness: relate("brand", { offset: 0.5 }) },
    },
  });
  expect(solid(result, "light")).toMatchObject({ l: 1, h: 20 });
});

test("relate follows the natural value of a palette without a rule", () => {
  const result = definePalette({ palettes: { blue: { hue: fix(250) }, twin: { hue: fix(250), chroma: relate("blue") } } });
  expect(solid(result, "twin").c).toBe(solid(result, "blue").c);
});

test("a palette that relates to a spread palette also counts for the distance", () => {
  const result = definePalette({
    palettes: {
      a: { hue: spread(), chroma: fix(0.15), lightness: fix(0.6) },
      b: { hue: relate("a", { offset: 90 }), chroma: fix(0.15), lightness: fix(0.6) },
      c: { hue: fix(180), chroma: fix(0.15), lightness: fix(0.6) },
    },
  });
  expect(near(result)).toEqual([]);
  const [, b, c] = result.palettes.map((p) => new Color("oklch", [p.solid.l, p.solid.c, p.solid.h]));
  expect(b!.deltaE2000(c!)).toBeGreaterThan(30);
});

test("an explicit full hue range is a circle, so a count does not put two palettes on the same hue", () => {
  const result = definePalette({ palettes: { s: { count: 4, hue: spread([0, 360]), chroma: fix(0.15), lightness: fix(0.6) } } });
  expect(near(result)).toEqual([]);
});

test("spread also works on chroma", () => {
  const result = definePalette({
    palettes: {
      a: { hue: fix(250), chroma: fix(0.2), lightness: fix(0.6) },
      b: { hue: fix(250), chroma: spread([0.02, 0.2]), lightness: fix(0.6) },
    },
  });
  // At the same hue and lightness, the chroma farthest from 0.2 is the low end.
  expect(solid(result, "b").c).toBeCloseTo(0.02, 3);
});

test("names, colors, rule kinds and values out of range are checked", () => {
  expect(() =>
    definePalette({ palettes: { series: { count: 2, hue: spread() }, "series-1": { color: "red" } } }),
  ).toThrow('Two palettes are named "series-1"');
  expect(() => definePalette({ palettes: { a: { color: "#ff000080" } } })).toThrow('The color of palette "a" must be opaque');
  expect(() => definePalette({ palettes: { a: { hue: { rule: "free" } as never } } })).toThrow('unknown rule "free"');
  expect(() => definePalette({ palettes: { a: { hue: fix(10), lightness: fix(1.5) } } })).toThrow(
    'The lightness of palette "a" must be between 0 and 1',
  );
  expect(() => definePalette({ palettes: { a: { hue: spread([0, 720]) } } })).toThrow("must be between 0 and 360");
});

test("palette names must work as CSS variable names", () => {
  expect(() => definePalette({ palettes: { "my brand": { color: "red" } } })).toThrow(
    'The palette name "my brand" must start with a letter and have only letters, digits and hyphens',
  );
});

// Hue exclusion: "no red, no blue". A spread hue avoids the excluded ranges.
// The ends of an excluded range can be used, so "inside" does not count them.
const inside = (h: number, [from, to]: readonly [number, number]) => (from <= to ? h > from && h < to : h > from || h < to);

test("a spread hue does not go into an excluded range", () => {
  const exclude = [[15, 45], [230, 270]] as const;
  const result = definePalette({ palettes: { series: { count: 5, hue: spread(undefined, { exclude }), shape: { solid: 1, text: 1 } } } });
  const hues = result.palettes.map((p) => p.solid.h);
  expect(hues).toHaveLength(5);
  for (const h of hues) for (const range of exclude) expect(inside(h, range), `hue ${h} in ${range.join("–")}`).toBe(false);
});

test("an excluded range can wrap past 360, and it works inside a given range", () => {
  const wrapped = definePalette({ palettes: { series: { count: 4, hue: spread(undefined, { exclude: [[330, 30]] }), shape: { solid: 1, text: 1 } } } });
  for (const { solid } of wrapped.palettes) expect(inside(solid.h, [330, 30])).toBe(false);
  const ranged = definePalette({ palettes: { series: { count: 3, hue: spread([0, 180], { exclude: [[60, 100]] }), shape: { solid: 1, text: 1 } } } });
  for (const { solid } of ranged.palettes) {
    expect(solid.h >= 0 && solid.h <= 180).toBe(true);
    expect(inside(solid.h, [60, 100])).toBe(false);
  }
});

test("the colors of a count use the whole hue that is left: the excluded parts do not take space", () => {
  // With 120–240 excluded, 4 colors go into the 240 degrees that are left, about 60 degrees apart.
  const result = definePalette({ palettes: { s: { count: 4, hue: spread(undefined, { exclude: [[120, 240]] }), chroma: fix(0.15), lightness: fix(0.7) } } });
  const hues = result.palettes.map((p) => p.solid.h).sort((a, b) => a - b);
  for (const h of hues) expect(inside(h, [120, 240])).toBe(false);
  const gaps = hues.map((h, i) => ((hues[(i + 1) % hues.length]! - h + 360) % 360)).sort((a, b) => a - b);
  expect(gaps[0]!).toBeGreaterThan(60);
});

test("on the full circle, the hue that is left is one arc across 0 degrees", () => {
  // With 15–45 excluded, the arc goes from 45 over 360 to 15: two colors go about half of it apart.
  const result = definePalette({ palettes: { s: { count: 2, hue: spread(undefined, { exclude: [[15, 45]] }), chroma: fix(0.15), lightness: fix(0.7) } } });
  const [a, b] = result.palettes.map((p) => p.solid.h);
  const apart = Math.min(Math.abs(a! - b!), 360 - Math.abs(a! - b!));
  expect(apart).toBeGreaterThan(150);
});

test("an exclusion that removes nothing does not change the result", () => {
  const series = (rule: ReturnType<typeof spread>) => definePalette({ palettes: { s: { count: 4, hue: rule, chroma: fix(0.15), lightness: fix(0.7) } } });
  const hues = (result: ReturnType<typeof definePalette>) => result.palettes.map((p) => p.solid.h);
  expect(hues(series(spread(undefined, { exclude: [[0, 0]] })))).toEqual(hues(series(spread())));
});

test("exclusion is checked", () => {
  const palette = (rule: object) => definePalette({ palettes: { a: { hue: fix(10), chroma: fix(0.1), lightness: fix(0.6), ...rule } } as never });
  expect(() => palette({ chroma: { rule: "spread", range: [0.05, 0.2], exclude: [[0.1, 0.15]] } })).toThrow("only a hue can exclude");
  expect(() => palette({ hue: spread(undefined, { exclude: [[10, 400]] }) })).toThrow("must be between 0 and 360");
  expect(() => palette({ hue: spread([0, 90], { exclude: [[0, 90]] }) })).toThrow("excludes all of its hues");
  expect(() => palette({ hue: spread(undefined, { exclude: [[0, 360]] }) })).toThrow("excludes all of its hues");
});
