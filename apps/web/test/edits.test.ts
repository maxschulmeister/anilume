import { categorical, definePalette, fix, neutral, parseConfig, radix12, radixCategories, relate, spread, type Config } from "@color/engine";
import { describe, expect, test } from "vitest";
import * as edits from "../src/lib/edits.ts";

const base: Config = { palettes: { brand: { color: "#3d63dd" }, neutral: neutral.tinted("brand") } };

/** Each edit must give a config that the schema accepts and that is plain JSON. */
const valid = (config: Config) => {
  expect(JSON.parse(JSON.stringify(config))).toEqual(config);
  parseConfig(config);
  return config;
};

describe("palettes", () => {
  test("a rename keeps the order and updates the rules that follow the palette", () => {
    const config = valid(edits.renamePalette(base, "brand", "accent"));
    expect(Object.keys(config.palettes)).toEqual(["accent", "neutral"]);
    expect(config.palettes.neutral!.hue).toEqual(relate("accent"));
    expect(() => definePalette(config)).not.toThrow();
  });

  test("a rename to a bad or used name changes nothing", () => {
    expect(edits.renamePalette(base, "brand", "9lives")).toBe(base);
    expect(edits.renamePalette(base, "brand", "neutral")).toBe(base);
    expect(edits.nameProblem(base, "9lives")).toMatch(/Start with a letter/);
    expect(edits.nameProblem(base, "neutral", "brand")).toMatch(/no other color/);
    expect(edits.nameProblem(base, "brand", "brand")).toBeUndefined();
  });

  test("the palettes that follow a palette are known before it is removed", () => {
    expect(edits.dependentsOf(base, "brand")).toEqual(["neutral"]);
    expect(edits.dependentsOf(base, "neutral")).toEqual([]);
    expect(Object.keys(edits.removePalette(base, "neutral").palettes)).toEqual(["brand"]);
  });

  test("a color changes to rules for the same solid step, and back", () => {
    const solid = definePalette(base).palettes[0]!.solid;
    const rules = valid(edits.toRules(base, "brand"));
    expect(rules.palettes.brand).toEqual({ hue: fix(Number(solid.h.toFixed(1))), chroma: fix(0.191), lightness: fix(0.543) });
    expect(rules.palettes.brand).toEqual({ hue: fix(266.8), chroma: fix(0.191), lightness: fix(0.543) });
    expect(edits.toColor(rules, "brand", "#3d63dd")).toEqual(base);
    // A color with rules stays as it is. A gray has the hue 0, as in the engine.
    expect(edits.toRules(rules, "brand")).toBe(rules);
    expect(edits.toRules({ palettes: { gray: { color: "#888888" } } }, "gray").palettes.gray!.hue).toEqual(fix(0));
  });

  test("a rule of undefined removes the rule", () => {
    const config = edits.setRule(edits.setRule(base, "neutral", "chroma", undefined), "neutral", "lightness", fix(0.5));
    expect(valid(config).palettes.neutral).toEqual({ hue: relate("brand"), lightness: fix(0.5) });
  });

  test("a count stays only while a rule spreads", () => {
    const withCount = edits.setCount({ palettes: { series: { hue: spread() } } }, "series", 4);
    expect(withCount.palettes.series!.count).toBe(4);
    expect(edits.setCount(withCount, "series", 1).palettes.series).toEqual({ hue: spread() });
    expect(valid(edits.setRule(withCount, "series", "hue", fix(20))).palettes.series).toEqual({ hue: fix(20) });
  });

  test("an edit of an unknown palette changes nothing", () => {
    expect(edits.setCount(base, "nobody", 3)).toBe(base);
  });
});

test("a tinted neutral follows brand, else the first color that can be followed", () => {
  expect(edits.tintSource(base)).toBe("brand");
  expect(edits.tintSource({ palettes: { neutral: neutral.pure(), sky: { color: "#7ce2fe" } } })).toBe("sky");
});

describe("categories", () => {
  test("the Radix categories and steps are the default", () => {
    expect(edits.categoriesOf(base)).toBe(radixCategories);
    expect(edits.shapeOf(base)).toBe(radix12);
  });

  test("a move of one part writes all categories to the config", () => {
    const config = valid(edits.moveCategory(base, "border", "end", 8.5));
    expect(config.categories).toEqual({ ...radixCategories, border: { range: [6, 8.5], main: 7 } });
  });

  test("the parts stay in order: a part that passes another pushes it", () => {
    const category = (config: Config) => edits.categoriesOf(config).border;
    expect(category(edits.moveCategory(base, "border", "start", 7.5))).toMatchObject({ range: [7.5, 8], main: 7.5 });
    expect(category(edits.moveCategory(base, "border", "start", 9))).toMatchObject({ range: [9, 9], main: 9 });
    expect(category(edits.moveCategory(base, "border", "end", 6.5))).toMatchObject({ range: [6, 6.5], main: 6.5 });
    expect(category(edits.moveCategory(base, "border", "main", 10))).toMatchObject({ range: [6, 10], main: 10 });
    expect(category(edits.moveCategory(base, "border", "main", 4))).toMatchObject({ range: [4, 8], main: 4 });
  });

  test("a typed value pushes from the category before the typing", () => {
    // Typing 11 in the end field of text gives 1, then 11. The 1 must not push start and main for good.
    const before = edits.categoriesOf(base).text!;
    const typed = edits.moveCategory(edits.moveCategory(base, "text", "end", 1, before), "text", "end", 11, before);
    expect(edits.categoriesOf(typed).text).toMatchObject({ range: [11, 11], main: 11 });
  });

  test("the parts stay on the ladder", () => {
    expect(edits.categoriesOf(edits.moveCategory(base, "text", "end", 40)).text!.range).toEqual([11, 12]);
    expect(edits.categoriesOf(edits.moveCategory(base, "background", "start", -3)).background!.range).toEqual([1, 2]);
    expect(edits.moveCategory(base, "text", "end", Number.NaN)).toBe(base);
    expect(edits.moveCategory(base, "nothing", "end", 3)).toBe(base);
  });

  test("the number of steps is set in the shared shape", () => {
    expect(valid(edits.setSteps(base, "border", 1)).shape).toEqual({ ...radix12, border: 1 });
    expect(edits.setSteps(base, "border", -1)).toBe(base);
    expect(edits.setSteps(base, "border", 1.5)).toBe(base);
  });

  test("a new category gets one step, and the engine accepts it", () => {
    const config = valid(edits.addCategory(base, "hover"));
    expect(config.categories!.hover).toEqual({ range: [6, 8], main: 7 });
    expect(config.shape!.hover).toBe(1);
    expect(definePalette(config).palettes[0]!.scales.light!.srgb).toHaveLength(13);
  });

  test("a bad category name is refused with an instruction", () => {
    expect(edits.addCategory(base, "text")).toBe(base);
    expect(edits.categoryNameProblem(base, "text")).toMatch(/no other category/);
    expect(edits.categoryNameProblem(base, "page")).toMatch(/page background/);
    // The text colors of a target have a space, so the rule for names already keeps them out.
    expect(edits.categoryNameProblem(base, "light text")).toMatch(/Start with a letter/);
    expect(edits.categoryNameProblem(base, "dark text")).toMatch(/Start with a letter/);
    expect(edits.categoryNameProblem(base, "2nd")).toMatch(/Start with a letter/);
  });

  test("a removed category leaves no steps and no limits against it", () => {
    let config = edits.updateLimit(edits.addLimit(base, "text"), "text", 1, { against: "background", min: 7 });
    config = { ...config, palettes: { ...config.palettes, series: categorical(2) } };
    const removed = valid(edits.removeCategory(config, "background"));
    expect(removed.categories).not.toHaveProperty("background");
    expect(removed.shape).not.toHaveProperty("background");
    expect(removed.categories!.text!.limits).toEqual([{ against: "page", min: 4.5 }]);
    expect(() => definePalette(removed)).not.toThrow();
    expect(valid(edits.removeCategory(config, "solid")).palettes.series!.shape).toEqual({ text: 1 });
  });

  test("a renamed category keeps its place, its steps and the limits against it", () => {
    let config = edits.updateLimit(edits.addLimit(base, "text"), "text", 1, { against: "solid", min: 3 });
    config = { ...config, palettes: { ...config.palettes, series: categorical(2) } };
    const renamed = valid(edits.renameCategory(config, "solid", "fill"));
    expect(Object.keys(renamed.categories!)).toEqual(["background", "component", "border", "fill", "text"]);
    expect(renamed.categories!.fill).toEqual(radixCategories.solid);
    expect(renamed.shape).toEqual({ background: 2, component: 3, border: 3, fill: 2, text: 2 });
    expect(renamed.palettes.series!.shape).toEqual({ fill: 1, text: 1 });
    expect(renamed.categories!.text!.limits).toEqual([
      { against: "page", min: 4.5 },
      { against: "fill", min: 3 },
    ]);
    // The colors are the same: only the name of the category changes.
    const colors = (c: Config) => definePalette(c).palettes.map((p) => p.scales.light!.srgb.map((step) => step.color));
    expect(colors(renamed)).toEqual(colors(config));
    expect(definePalette(renamed).palettes[0]!.scales.light!.srgb[8]!.category).toBe("fill");
  });

  test("a category rename to a bad name or of a missing category changes nothing", () => {
    expect(edits.renameCategory(base, "solid", "text")).toBe(base);
    expect(edits.renameCategory(base, "solid", "page")).toBe(base);
    expect(edits.renameCategory(base, "solid", "2nd")).toBe(base);
    expect(edits.renameCategory(base, "solid", "solid")).toBe(base);
    expect(edits.renameCategory(base, "hover", "press")).toBe(base);
  });

  test("limits are added, changed and removed", () => {
    const added = valid(edits.addLimit(base, "border"));
    expect(added.categories!.border!.limits).toEqual([{ against: "page", min: 3 }]);
    const apca = valid(edits.updateLimit(added, "border", 0, { model: "apca", min: 30 }));
    expect(apca.categories!.border!.limits).toEqual([{ against: "page", min: 30, model: "apca" }]);
    expect(edits.updateLimit(apca, "border", 0, { model: "wcag" }).categories!.border!.limits).toEqual([{ against: "page", min: 30 }]);
    expect(edits.removeLimit(added, "border", 0).categories!.border).toEqual(radixCategories.border);
  });
});

describe("contexts and options", () => {
  test("a background is set and removed without leftovers", () => {
    const dark = valid(edits.setBackground(base, "dark", "#000000"));
    expect(dark.contexts).toEqual({ dark: "#000000" });
    expect(edits.setBackground(dark, "dark", undefined)).toEqual(base);
  });

  test("the distance options are removed when they are the default", () => {
    const distance = valid(edits.setDistance(base, { deficiencies: true, minimum: 15 }));
    expect(distance.distance).toEqual({ deficiencies: true, minimum: 15 });
    expect(edits.setDistance(distance, { minimum: undefined }).distance).toEqual({ deficiencies: true });
    expect(edits.setDistance(edits.setDistance(distance, { minimum: undefined }), { deficiencies: false })).toEqual(base);
  });
});
