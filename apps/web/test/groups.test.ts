import { categorical, definePalette, fix, neutral, relate, semantics, spread, type Config } from "@color/engine";
import { expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { groupColors, type ColorRow } from "../src/lib/groups.ts";

const names = (config: Config, withResult = true) => {
  const groups = groupColors(config, withResult ? definePalette(config) : null);
  return Object.fromEntries(Object.entries(groups).map(([group, rows]) => [group, (rows as readonly ColorRow[]).map((row) => row.name)]));
};

test("the default config has one color in each group", () => {
  expect(names(defaultConfig)).toEqual({
    colors: ["brand"],
    gray: ["neutral"],
    status: ["negative", "warning", "positive", "info"],
    charts: ["series"],
  });
});

test("the groups are the same before the first result", () => {
  expect(names(defaultConfig, false)).toEqual(names(defaultConfig));
  const harmonic: Config = { palettes: { brand: { color: "#3d63dd" }, neutral: neutral.harmonic("brand") } };
  expect(names(harmonic, false)).toEqual(names(harmonic));
});

test("the brand color is the first color", () => {
  const config: Config = { palettes: { accent: { hue: spread() }, neutral: neutral.pure(), brand: { color: "#3d63dd" } } };
  expect(names(config).colors).toEqual(["brand", "accent"]);
});

test("a row has the config and the result of each member", () => {
  const groups = groupColors(defaultConfig, definePalette(defaultConfig));
  const series = groups.charts[0]!;
  expect(series.config).toEqual(categorical(5));
  expect(series.palettes.map((p) => p.name)).toEqual(["series-1", "series-2", "series-3", "series-4", "series-5"]);
  expect(groups.colors[0]!.palettes.map((p) => p.name)).toEqual(["brand"]);
  expect(groupColors(defaultConfig, null).colors[0]!.palettes).toEqual([]);
});

test("the other names of the status roles are status colors", () => {
  const config: Config = { palettes: { brand: { color: "#3d63dd" }, danger: { hue: spread([15, 35]) }, success: { hue: spread([135, 165]) } } };
  expect(names(config)).toEqual({ colors: ["brand"], gray: [], status: ["danger", "success"], charts: [] });
});

test("a color with a count is a chart color, also with a status name", () => {
  const config: Config = { palettes: { brand: { color: "#3d63dd" }, info: { count: 3, hue: spread() } } };
  expect(names(config)).toEqual({ colors: ["brand"], gray: [], status: [], charts: ["info"] });
});

test("a gray is a color without a value that the engine makes gray", () => {
  const config: Config = {
    palettes: {
      brand: { color: "#3d63dd" },
      slate: { hue: relate("brand"), chroma: fix(0.02) },
      // An exact gray value stays where the user put it.
      stone: { color: "#888888" },
      ...semantics.classic(),
    },
  };
  expect(names(config)).toEqual({ colors: ["brand", "stone"], gray: ["slate"], status: ["negative", "warning", "positive", "info"], charts: [] });
  expect(names(config, false)).toEqual(names(config));
});

test("a pinned row stays in its group, also when its color moves it to another group", () => {
  const exact: Config = { ...defaultConfig, palettes: { ...defaultConfig.palettes, neutral: { color: "#8b8d98" } } };
  expect(names(exact).gray).toEqual([]);
  const pinned = groupColors(exact, definePalette(exact), { neutral: "gray" });
  expect(pinned.gray.map((row) => row.name)).toEqual(["neutral"]);
  expect(pinned.colors.map((row) => row.name)).toEqual(["brand"]);
  // A pin of a name that is not there changes nothing.
  expect(groupColors(defaultConfig, null, { gone: "status" })).toEqual(groupColors(defaultConfig, null));
});
