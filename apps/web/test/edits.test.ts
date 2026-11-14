import { categorical, definePalette, fix, neutral, parseConfig, radix12, radixCategories, relate, semantics, spread, type Config } from "@color/engine";
import { describe, expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import * as edits from "../src/lib/edits.ts";

const base: Config = { palettes: { brand: { color: "#3d63dd" }, neutral: neutral.tinted("brand") } };

/** Each edit must give a config that the schema accepts and that is plain JSON. */
const valid = (config: Config) => {
  expect(JSON.parse(JSON.stringify(config))).toEqual(config);
  parseConfig(config);
  return config;
};

describe("palettes", () => {
  test("a new palette gets a free name and a free hue", () => {
    const first = edits.addPalette(base);
    expect(first.name).toBe("palette");
    expect(valid(first.config).palettes.palette).toEqual({ hue: spread() });
    expect(edits.addPalette(first.config).name).toBe("palette-2");
  });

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
    const rules = valid(edits.toRules(base, "brand", solid));
    expect(rules.palettes.brand).toEqual({ hue: fix(266.8), chroma: fix(0.191), lightness: fix(0.543) });
    expect(edits.toColor(rules, "brand", "#3d63dd")).toEqual(base);
  });

  test("a rule of undefined removes the rule", () => {
    const config = edits.setRule(edits.setRule(base, "neutral", "chroma", undefined), "neutral", "lightness", fix(0.5));
    expect(valid(config).palettes.neutral).toEqual({ hue: relate("brand"), lightness: fix(0.5) });
  });

  test("a count stays only while a rule spreads", () => {
    const withCount: Config = { palettes: { series: { count: 4, hue: spread() } } };
    expect(valid(edits.setRule(withCount, "series", "hue", fix(20))).palettes.series).toEqual({ hue: fix(20) });
  });

  test("adjust and the palette shape are removed when they are the default", () => {
    const on = edits.setAdjust(base, "brand", true);
    expect(on.palettes.brand!.adjust).toBe(true);
    expect(edits.setAdjust(on, "brand", false)).toEqual(base);
    const charts: Config = { palettes: { series: categorical(3) } };
    expect(edits.shareShape(charts, "series").palettes.series).not.toHaveProperty("shape");
  });

  test("an override is set for one step and removed without leftovers", () => {
    const one = valid(edits.setOverride(base, "brand", "dark", 12, "#eeeeee"));
    expect(one.palettes.brand!.overrides).toEqual({ dark: { "12": "#eeeeee" } });
    const two = edits.setOverride(one, "brand", "light", 1, "#fdfdfd");
    expect(edits.setOverride(two, "brand", "dark", 12, undefined).palettes.brand!.overrides).toEqual({ light: { "1": "#fdfdfd" } });
    expect(edits.setOverride(one, "brand", "dark", 12, undefined)).toEqual(base);
  });

  test("an edit of an unknown palette changes nothing", () => {
    expect(edits.setAdjust(base, "nobody", true)).toBe(base);
  });
});

describe("group controls", () => {
  test("a gray control changes each gray, with its name", () => {
    expect(edits.applyNeutral(base, "pure", ["neutral"]).palettes.neutral).toEqual(neutral.pure());
    expect(edits.applyNeutral(base, "harmonic", ["neutral"]).palettes.neutral).toEqual(neutral.harmonic("brand"));
    const slate = edits.renamePalette(base, "neutral", "slate");
    const pure = valid(edits.applyNeutral(slate, "pure", ["slate"]));
    expect(Object.keys(pure.palettes)).toEqual(["brand", "slate"]);
    expect(pure.palettes.slate).toEqual(neutral.pure());
    const two: Config = { palettes: { brand: { color: "#3d63dd" }, slate: neutral.pure(), stone: neutral.pure() } };
    const tinted = valid(edits.applyNeutral(two, "tinted", ["slate", "stone"]));
    expect([tinted.palettes.slate, tinted.palettes.stone]).toEqual([neutral.tinted("brand"), neutral.tinted("brand")]);
  });

  test("a tinted gray follows a color that is not a gray", () => {
    expect(edits.tintSource({ palettes: { neutral: neutral.pure(), sky: { color: "#7ce2fe" } } }, ["neutral"])).toBe("sky");
    expect(edits.tintSource({ palettes: { slate: neutral.pure(), sky: { color: "#7ce2fe" } } }, ["slate"])).toBe("sky");
    const alone: Config = { palettes: { slate: neutral.pure() } };
    expect(edits.tintSource(alone, ["slate"])).toBeUndefined();
    expect(edits.applyNeutral(alone, "tinted", ["slate"])).toBe(alone);
  });

  test("a new gray gets a free name", () => {
    const exact: Config = { palettes: { brand: { color: "#3d63dd" }, neutral: { color: "#888888" } } };
    const added = valid(edits.applyNeutral(exact, "tinted", []));
    expect(added.palettes.neutral).toEqual({ color: "#888888" });
    expect(added.palettes["neutral-2"]).toEqual(neutral.tinted("brand"));
    expect(Object.keys(edits.applyNeutral({ palettes: { brand: { color: "#3d63dd" } } }, "pure", []).palettes)).toEqual(["brand", "neutral"]);
  });

  test("a gray option is selected only when each gray is equal to it", () => {
    expect(edits.neutralChoice(defaultConfig, ["neutral"])).toBe("tinted");
    const slate = edits.renamePalette(base, "neutral", "slate");
    expect(edits.neutralChoice(slate, ["slate"])).toBe("tinted");
    const mixed: Config = { palettes: { brand: { color: "#3d63dd" }, slate: neutral.pure(), stone: neutral.tinted("brand") } };
    expect(edits.neutralChoice(mixed, ["slate", "stone"])).toBeUndefined();
    expect(edits.neutralChoice(edits.setRule(base, "neutral", "chroma", fix(0.02)), ["neutral"])).toBeUndefined();
    expect(edits.neutralChoice(base, [])).toBeUndefined();
  });

  test("a status control changes the status colors by role, with their names", () => {
    const classic = valid(edits.applySemantics(base, "classic", []));
    expect(classic.palettes).toMatchObject(semantics.classic());
    expect(classic.distance).toBeUndefined();
    const names = ["negative", "warning", "positive", "info"];
    const safe = valid(edits.applySemantics(classic, "withoutRedGreen", names));
    expect(safe.palettes).toMatchObject(semantics.withoutRedGreen());
    expect(safe.distance).toEqual({ deficiencies: true });

    const preset = semantics.classic();
    const renamed: Config = { palettes: { brand: { color: "#3d63dd" }, danger: preset.negative, warning: preset.warning, success: preset.positive, info: preset.info } };
    const other = valid(edits.applySemantics(renamed, "withoutRedGreen", ["danger", "warning", "success", "info"]));
    expect(Object.keys(other.palettes)).toEqual(["brand", "danger", "warning", "success", "info"]);
    expect(other.palettes.danger).toEqual(semantics.withoutRedGreen().negative);
    expect(other.palettes.success).toEqual(semantics.withoutRedGreen().positive);
  });

  test("a missing status role gets the name of the preset", () => {
    const one: Config = { palettes: { brand: { color: "#3d63dd" }, danger: semantics.classic().negative } };
    const all = valid(edits.applySemantics(one, "classic", ["danger"]));
    expect(Object.keys(all.palettes)).toEqual(["brand", "danger", "warning", "positive", "info"]);
  });

  test("a status option is selected only when each role has a color equal to it", () => {
    const names = ["negative", "warning", "positive", "info"];
    expect(edits.semanticsChoice(defaultConfig, names)).toBe("classic");
    expect(edits.semanticsChoice(edits.setRule(defaultConfig, "warning", "hue", fix(80)), names)).toBeUndefined();
    const one: Config = { palettes: { brand: { color: "#3d63dd" }, danger: semantics.classic().negative } };
    expect(edits.semanticsChoice(one, ["danger"])).toBeUndefined();
    const all = edits.applySemantics(one, "withoutRedGreen", ["danger"]);
    expect(edits.semanticsChoice(all, ["danger", "warning", "positive", "info"])).toBe("withoutRedGreen");
  });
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
    expect(edits.categoryNameProblem(base, "text")).toMatch(/no other group/);
    expect(edits.categoryNameProblem(base, "page")).toMatch(/is the background/);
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

  test("strict mode and the distance options are removed when they are the default", () => {
    expect(valid(edits.setStrict(base, true)).strict).toBe(true);
    expect(edits.setStrict(edits.setStrict(base, true), false)).toEqual(base);
    const distance = valid(edits.setDistance(base, { deficiencies: true, minimum: 15 }));
    expect(distance.distance).toEqual({ deficiencies: true, minimum: 15 });
    expect(edits.setDistance(distance, { minimum: undefined }).distance).toEqual({ deficiencies: true });
    expect(edits.setDistance(edits.setDistance(distance, { minimum: undefined }), { deficiencies: false })).toEqual(base);
  });
});

describe("text contrast", () => {
  test("the default text target is AA, and AAA is 7 against the background", () => {
    expect(edits.textContrast(base)).toBe("aa");
    const aaa = valid(edits.setTextContrast(base, "aaa"));
    expect(edits.categoriesOf(aaa).text!.limits).toEqual([{ against: "page", min: 7 }]);
    expect(edits.textContrast(aaa)).toBe("aaa");
  });

  test("a return to the default target gives the default config", () => {
    expect(edits.setTextContrast(base, "aa")).toBe(base);
    expect(edits.setTextContrast(edits.setTextContrast(base, "aaa"), "aa")).toEqual(base);
  });

  test("the other limits of the text group stay", () => {
    const config = edits.updateLimit(edits.addLimit(base, "text"), "text", 1, { against: "component", min: 4.5 });
    const aaa = valid(edits.setTextContrast(config, "aaa"));
    expect(edits.categoriesOf(aaa).text!.limits).toEqual([
      { against: "page", min: 7 },
      { against: "component", min: 4.5 },
    ]);
  });

  test("a different target selects no level, and a level adds a missing target", () => {
    const other = edits.updateLimit(base, "text", 0, { min: 6 });
    expect(edits.textContrast(other)).toBe("other");
    expect(edits.textContrast(edits.updateLimit(base, "text", 0, { model: "apca", min: 60 }))).toBe("other");
    const none = edits.removeLimit(base, "text", 0);
    expect(edits.textContrast(none)).toBe("other");
    expect(edits.categoriesOf(valid(edits.setTextContrast(none, "aa"))).text!.limits).toEqual([{ against: "page", min: 4.5 }]);
  });

  test("without a text group there is no text contrast", () => {
    const renamed = edits.renameCategory(base, "text", "label");
    expect(edits.textContrast(renamed)).toBe("none");
    expect(edits.setTextContrast(renamed, "aaa")).toBe(renamed);
  });
});

describe("chart colors", () => {
  test("the count is the count of the first color with a count", () => {
    expect(edits.chartCount(defaultConfig)).toBe(5);
    expect(edits.chartCount(base)).toBe(0);
  });

  test("a new count keeps the chart preset", () => {
    expect(valid(edits.setChartCount(defaultConfig, 8)).palettes.series).toEqual(categorical(8));
    // Above 8, the preset also spreads the lightness.
    expect(valid(edits.setChartCount(defaultConfig, 12)).palettes.series).toEqual(categorical(12));
    expect(valid(edits.setChartCount(defaultConfig, 1)).palettes.series).toEqual(categorical(1));
  });

  test("a changed chart color keeps its rules and gets the count", () => {
    const custom = edits.setAdjust(defaultConfig, "series", true);
    expect(valid(edits.setChartCount(custom, 3)).palettes.series).toEqual({ ...categorical(5), adjust: true, count: 3 });
    expect(valid(edits.setChartCount(custom, 1)).palettes.series!.count).toBe(1);
  });

  test("0 removes each color with a count, and a count adds the chart colors again", () => {
    const config: Config = { palettes: { ...base.palettes, series: categorical(5), extra: { count: 2, hue: spread() } } };
    const none = valid(edits.setChartCount(config, 0));
    expect(Object.keys(none.palettes)).toEqual(["brand", "neutral"]);
    expect(valid(edits.setChartCount(none, 4)).palettes.series).toEqual(categorical(4));
    expect(edits.setChartCount(config, 2.5)).toBe(config);
    expect(edits.setChartCount(config, -1)).toBe(config);
  });

  test("a count above the maximum becomes the maximum, so an old link with more chart colors can get fewer", () => {
    const many: Config = { palettes: { ...base.palettes, series: categorical(16) } };
    expect(valid(edits.setChartCount(many, 15)).palettes.series).toEqual(categorical(edits.MAX_CHART_COUNT));
    expect(valid(edits.setChartCount(defaultConfig, 13)).palettes.series).toEqual(categorical(edits.MAX_CHART_COUNT));
  });

  test("the chart colors get a free name", () => {
    const taken: Config = { palettes: { ...base.palettes, series: { color: "#12a594" } } };
    expect(Object.keys(edits.setChartCount(taken, 3).palettes)).toEqual(["brand", "neutral", "series", "series-2"]);
  });
});

test("a new color can get a name for designers", () => {
  expect(edits.addPalette(base, "accent").name).toBe("accent");
});
