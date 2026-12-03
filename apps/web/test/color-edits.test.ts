import { categorical, definePalette, fix, neutral, parseConfig, radix12, relate, semantics, spread, type Config } from "@color/engine";
import { describe, expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import * as edits from "../src/lib/edits.ts";

// The edits of the main screen: every row is a color with constraints.

const valid = (config: Config) => {
  expect(JSON.parse(JSON.stringify(config))).toEqual(config);
  parseConfig(config);
  return config;
};

const base: Config = { palettes: { brand: { color: "#3d63dd" }, neutral: neutral.tinted("brand") } };

describe("steps of one color", () => {
  test("a color gets its own number of steps in one category; the others follow the shared number", () => {
    const config = valid(edits.setPaletteSteps(base, "neutral", "text", 0));
    expect(config.palettes.neutral!.shape).toEqual({ ...radix12, text: 0 });
    expect(edits.ownSteps(config, "neutral", "text")).toBe(0);
    expect(edits.ownSteps(config, "neutral", "solid")).toBeUndefined();
  });

  test("back to the shared number in each category: the color has no shape of its own", () => {
    const own = edits.setPaletteSteps(base, "neutral", "text", 0);
    expect(edits.setPaletteSteps(own, "neutral", "text", undefined)).toEqual(base);
    expect(edits.setPaletteSteps(own, "neutral", "text", 2)).toEqual(base);
  });

  test("a color with its own shape has no steps in a category that its shape does not name", () => {
    const config: Config = { palettes: { ...base.palettes, distinct: categorical(5) } };
    expect(edits.setPaletteSteps(config, "distinct", "text", 2).palettes.distinct!.shape).toEqual({ solid: 1, text: 2 });
    // A new category is not in the own shape: it has no steps, also after the next edit of this color.
    const added = edits.addCategory(config, "accent");
    expect(edits.ownSteps(added, "distinct", "accent")).toBe(0);
    expect(edits.setPaletteSteps(added, "distinct", "text", 2).palettes.distinct!.shape).toEqual({ solid: 1, text: 2 });
  });

  test("a new shared number also changes the colors that follow it, not the colors with their own number", () => {
    const config: Config = { palettes: { ...base.palettes, distinct: categorical(5), accent: { hue: spread(), shape: { ...radix12, text: 1 } } } };
    const next = valid(edits.setSteps(config, "solid", 3));
    expect(next.shape).toEqual({ ...radix12, solid: 3 });
    // Solid 1 is its own number: it stays.
    expect(next.palettes.distinct!.shape).toEqual({ solid: 1, text: 1 });
    // Solid 2 followed the shared number.
    expect(next.palettes.accent!.shape).toEqual({ ...radix12, solid: 3, text: 1 });
  });
});

describe("the constraints of a color", () => {
  test("a constraint of an exact color first fixes the other values of its solid step, also before the first result", () => {
    const config = valid(edits.setConstraint(base, "brand", "hue", spread([70, 80])));
    expect(config.palettes.brand).toEqual({ hue: spread([70, 80]), chroma: fix(0.191), lightness: fix(0.543) });
  });

  test("a constraint of a color with rules changes only that rule", () => {
    const config = valid(edits.setConstraint(base, "neutral", "chroma", undefined));
    expect(config.palettes.neutral).toEqual({ hue: relate("brand") });
  });

  test("a hue range to include replaces the range; ranges to exclude add up; a click removes one", () => {
    let config: Config = { palettes: { distinct: categorical(5) } };
    config = edits.addHueRange(config, "distinct", "exclude", [15, 45]);
    config = valid(edits.addHueRange(config, "distinct", "exclude", [230, 270]));
    expect(config.palettes.distinct!.hue).toEqual(spread(undefined, { exclude: [[15, 45], [230, 270]] }));
    config = valid(edits.addHueRange(config, "distinct", "include", [60, 200]));
    expect(config.palettes.distinct!.hue).toEqual(spread([60, 200], { exclude: [[15, 45], [230, 270]] }));
    config = valid(edits.removeExclude(config, "distinct", 0));
    expect(config.palettes.distinct!.hue).toEqual(spread([60, 200], { exclude: [[230, 270]] }));
    expect(edits.removeExclude(config, "distinct", 0).palettes.distinct!.hue).toEqual(spread([60, 200]));
  });

  test("a drag changes one excluded range; the other ranges and the included range stay", () => {
    const config: Config = { palettes: { distinct: { ...categorical(5), hue: spread([60, 200], { exclude: [[15, 45], [230, 270]] }) } } };
    expect(valid(edits.setExclude(config, "distinct", 1, [350, 40])).palettes.distinct!.hue).toEqual(spread([60, 200], { exclude: [[15, 45], [350, 40]] }));
    // A color without excluded ranges does not change.
    expect(edits.setExclude(base, "neutral", 0, [1, 2])).toBe(base);
  });

  test("a range on an exact color keeps its other values", () => {
    const config = valid(edits.addHueRange(base, "brand", "exclude", [15, 45]));
    expect(config.palettes.brand).toEqual({ hue: spread(undefined, { exclude: [[15, 45]] }), chroma: fix(0.191), lightness: fix(0.543) });
  });

  test("more colors: a color without a free value gets a free hue; back to 1 removes the count", () => {
    const alone: Config = { palettes: { brand: base.palettes.brand! } };
    const two = valid(edits.setColors(alone, "brand", 2));
    expect(two.palettes.brand).toEqual({ count: 2, hue: spread(), chroma: fix(0.191), lightness: fix(0.543) });
    const series: Config = { palettes: { distinct: categorical(5) } };
    expect(edits.setColors(series, "distinct", 6).palettes.distinct).toEqual({ ...categorical(5), count: 6 });
    expect(edits.setColors(series, "distinct", 1).palettes.distinct).toEqual({ hue: spread(), shape: { solid: 1, text: 1 } });
    // The engine cannot follow a count: a color that others follow keeps one color.
    expect(edits.colorsProblem(base, "brand", 2)).toMatch(/Other colors follow this color/);
    expect(edits.setColors(base, "brand", 2)).toBe(base);
    expect(edits.colorsProblem(base, "neutral", 2)).toBeUndefined();
  });

  test("more colors are not possible when a name of the new colors is taken", () => {
    // The colors of a count have the name and a number: "info-1", "info-2".
    const { config } = edits.duplicatePalette(defaultConfig, "info");
    expect(edits.colorsProblem(config, "info", 2)).toBe("Another color has the name “info-2”. Change one of the names.");
    expect(edits.setColors(config, "info", 2)).toBe(config);
    expect(edits.colorsProblem(defaultConfig, "info", 2)).toBeUndefined();
  });
});

describe("add, duplicate and remove a color", () => {
  test("each starting value gives a normal row at the end of the list", () => {
    const add = (preset: edits.Preset) => edits.addPreset(defaultConfig, preset);
    expect(add("blank")).toMatchObject({ name: "color", config: { palettes: { color: { hue: spread() } } } });
    expect(add("neutral")).toMatchObject({ name: "neutral-2", config: { palettes: { "neutral-2": neutral.tinted("brand") } } });
    expect(add("negative")).toMatchObject({ name: "negative-2", config: { palettes: { "negative-2": semantics.classic().negative } } });
    expect(add("info").config.palettes["info-2"]).toEqual(semantics.classic().info);
    // "distinct-1" to "distinct-5" are the names of the default distinct colors.
    // Distinct starts as the default distinct colors: no red and no blue.
    expect(add("distinct")).toMatchObject({ name: "distinct-6", config: { palettes: { "distinct-6": defaultConfig.palettes.distinct } } });
    const { config, name } = add("warning");
    expect(Object.keys(config.palettes).at(-1)).toBe(name);
    valid(config);
  });

  test("with the color-blind safe theme, a status color gets the range without red and green", () => {
    const safe = edits.setColorBlindSafe(defaultConfig, true);
    expect(edits.addPreset(safe, "negative").config.palettes["negative-2"]).toEqual(semantics.withoutRedGreen().negative);
  });

  test("Distinct uses the categories of the config, also after a rename or a remove", () => {
    // "solid" is now "fill": the step goes to the category at the same place on the lightness scale.
    const renamed = edits.renameCategory(defaultConfig, "solid", "fill");
    expect(valid(edits.addPreset(renamed, "distinct").config).palettes["distinct-6"]!.shape).toEqual({ fill: 1, text: 1 });
    // Without a category at that place, that step goes away.
    const removed = edits.removeCategory(defaultConfig, "text");
    expect(valid(edits.addPreset(removed, "distinct").config).palettes["distinct-6"]!.shape).toEqual({ solid: 1 });
  });

  test("a neutral without a color to follow is a pure gray", () => {
    expect(edits.addPreset({ palettes: {} }, "neutral").config.palettes.neutral).toEqual(neutral.pure());
  });

  test("a new name is not a name of the colors of a count", () => {
    let { config, name } = edits.addPreset(defaultConfig, "blank");
    config = edits.setColors(config, name, 3);
    // "color" has the colors "color-1" to "color-3".
    expect(edits.addPreset(config, "blank").name).toBe("color-4");
    expect(edits.nameProblem(config, "color-2")).toBe("Use a name that no other color has.");
    expect(edits.nameProblem(config, "distinct-5", "brand")).toBe("Use a name that no other color has.");
    // A rename of a count also renames its colors: "brand-1" and "brand-2" are taken.
    const two = edits.setColors(defaultConfig, "neutral", 2);
    expect(edits.nameProblem({ ...two, palettes: { ...two.palettes, "gray-2": { hue: spread() } } }, "gray", "neutral")).toBe("Use a name that no other color has.");
  });

  test("a duplicate comes after its color, with a free name", () => {
    const { config, name } = edits.duplicatePalette(base, "brand");
    expect(name).toBe("brand-2");
    expect(Object.keys(config.palettes)).toEqual(["brand", "brand-2", "neutral"]);
    expect(config.palettes["brand-2"]).toEqual(base.palettes.brand);
  });

  test("a removed color gives the colors that follow it the values that they have now, and drops palette exclusions targeting it", () => {
    const result = definePalette(base);
    const { config, detached } = edits.removeKeepingFollowers(base, "brand", result);
    expect(detached).toEqual(["neutral"]);
    expect(Object.keys(config.palettes)).toEqual(["neutral"]);
    expect(config.palettes.neutral).toEqual({ hue: fix(266.8), chroma: fix(0.012) });
    valid(config);

    const withExclude: Config = {
      palettes: {
        brand: { color: "#3d63dd" },
        warning: semantics.classic().warning,
        distinct: { ...categorical(5), hue: spread(undefined, { exclude: [{ palette: "brand", within: 25 }, { palette: "warning", within: 10 }] }) },
      },
    };
    const afterRemove = edits.removeKeepingFollowers(withExclude, "warning", null).config;
    expect(valid(afterRemove).palettes.distinct!.hue).toEqual(spread(undefined, { exclude: [{ palette: "brand", within: 25 }] }));
    const afterSecond = edits.removeKeepingFollowers(afterRemove, "brand", null).config;
    expect(valid(afterSecond).palettes.distinct!.hue).toEqual(spread());
  });

  test("renaming a palette also renames palette exclusions targeting it", () => {
    const renamed = edits.renamePalette(defaultConfig, "brand", "primary");
    const exclude = renamed.palettes.distinct!.hue?.rule === "spread" ? renamed.palettes.distinct!.hue.exclude : [];
    expect(exclude).toContainEqual({ palette: "primary", within: 25 });
    expect(exclude).not.toContainEqual({ palette: "brand", within: 25 });
    valid(renamed);
  });

  test("adding, toggling, updating and removing palette exclusions", () => {
    let config: Config = { palettes: { brand: { color: "#3d63dd" }, distinct: categorical(5) } };
    config = valid(edits.addPaletteExclude(config, "distinct", "brand", 25));
    expect(config.palettes.distinct!.hue).toEqual(spread(undefined, { exclude: [{ palette: "brand", within: 25 }] }));
    // Updating an existing palette exclusion replaces its distance instead of duplicating.
    config = valid(edits.addPaletteExclude(config, "distinct", "brand", 30));
    expect(config.palettes.distinct!.hue).toEqual(spread(undefined, { exclude: [{ palette: "brand", within: 30 }] }));
    // Cannot exclude self.
    expect(edits.addPaletteExclude(config, "distinct", "distinct", 20)).toBe(config);
    // Toggle removes when present, adds when absent.
    config = valid(edits.togglePaletteExclude(config, "distinct", "brand", 20));
    expect(config.palettes.distinct!.hue).toEqual(spread());
    config = valid(edits.togglePaletteExclude(config, "distinct", "brand", 20));
    expect(config.palettes.distinct!.hue).toEqual(spread(undefined, { exclude: [{ palette: "brand", within: 20 }] }));
    // setExclude updates a palette exclusion by index.
    config = valid(edits.setExclude(config, "distinct", 0, { palette: "brand", within: 15 }));
    expect(config.palettes.distinct!.hue).toEqual(spread(undefined, { exclude: [{ palette: "brand", within: 15 }] }));
  });

  test("Distinct preset only excludes default palettes that exist in the config", () => {
    const minimal: Config = { palettes: { brand: { color: "#3d63dd" } } };
    const added = edits.addPreset(minimal, "distinct");
    expect(valid(added.config).palettes.distinct!.hue).toEqual(spread(undefined, { exclude: [{ palette: "brand", within: 25 }] }));
    const empty = edits.addPreset({ palettes: {} }, "distinct");
    expect(valid(empty.config).palettes.distinct!.hue).toEqual(spread());
  });
});

describe("color-blind safe", () => {
  test("on: the status colors get the ranges without red and green, and the distance includes color blindness", () => {
    const safe = valid(edits.setColorBlindSafe(defaultConfig, true));
    expect(edits.isColorBlindSafe(safe)).toBe(true);
    expect(edits.isColorBlindSafe(defaultConfig)).toBe(false);
    const ranges = semantics.withoutRedGreen();
    for (const name of ["negative", "warning", "positive", "info"] as const) expect(safe.palettes[name]!.hue).toEqual(ranges[name].hue);
    expect(safe.distance).toEqual({ deficiencies: true });
    expect(safe.palettes.brand).toEqual(defaultConfig.palettes.brand);
  });

  test("off gives back the classic ranges", () => {
    expect(edits.setColorBlindSafe(edits.setColorBlindSafe(defaultConfig, true), false)).toEqual(defaultConfig);
  });

  test("a status color is found by its range, also with another name; its excluded ranges stay", () => {
    const config: Config = { palettes: { error: { hue: spread([15, 35], { exclude: [[20, 25]] }) } } };
    expect(edits.setColorBlindSafe(config, true).palettes.error!.hue).toEqual(spread([35, 55], { exclude: [[20, 25]] }));
  });
});
