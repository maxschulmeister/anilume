import { categorical, definePalette, neutral, radixCategories, semantics, toCss, toJson, toShadcn, toTailwind, type PaletteResult } from "@color/engine";
import { describe, expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { chooseChart, chooseRole, exportCode, exportFormats, exportRoles, pickStep, previewRoles, renameRoles, selectRoles, themeTokens } from "../src/lib/roles.ts";

const result = definePalette(defaultConfig);

/** The variables of the first block for a selector in an exported stylesheet. */
function exported(css: string, selector: string): Record<string, string> {
  const block = css.slice(css.indexOf(`${selector} {`)).split("}")[0]!;
  return Object.fromEntries([...block.matchAll(/(--[\w-]+): ([^;]+);/g)].map((m) => [m[1]!, m[2]!]));
}

test("the roles of the default config", () => {
  const roles = previewRoles(result)!;
  expect(roles.primary.name).toBe("brand");
  expect(roles.neutral.name).toBe("neutral");
  expect(Object.keys(roles.semantic)).toEqual(["negative", "warning", "positive", "info"]);
  expect(roles.charts.map((p) => p.name)).toEqual(["distinct-1", "distinct-2", "distinct-3", "distinct-4", "distinct-5"]);
});

test("the preview shows the same colors as the shadcn export", () => {
  // Also without "brand": then the export takes another palette as the primary, and the preview must follow.
  const { brand: _, ...withoutBrand } = defaultConfig.palettes;
  const noBrand = definePalette({ ...defaultConfig, palettes: { ...withoutBrand, neutral: neutral.pure() } });
  for (const each of [result, noBrand]) {
    const css = toShadcn(each);
    const roles = previewRoles(each)!;
    for (const [mode, selector] of [["light", ":root, .light"], ["dark", ".dark"]] as const) {
      const tokens: Record<string, string> = themeTokens(roles, mode, "srgb");
      roles.charts.slice(0, 5).forEach((palette, i) => (tokens[`--chart-${i + 1}`] = tokens[`--pv-chart-${i + 1}`]!));
      for (const [name, value] of Object.entries(exported(css, selector))) {
        if (name.startsWith("--sidebar-primary") || name === "--sidebar-ring") continue;
        expect(tokens[name], `${name} in ${mode}`).toBe(value);
      }
    }
  }
});

/** The result with copies of its first palette as the destructive palette and the 5 chart palettes, which the shadcn export needs. */
const withCopies = (each: PaletteResult): PaletteResult => {
  const first = each.palettes[0]!;
  const copies = ["negative", "chart-1", "chart-2", "chart-3", "chart-4", "chart-5"].map((name) => ({ ...first, name, source: name }));
  return { ...each, palettes: [...each.palettes, ...copies] };
};

test("the preview follows a solid target on a text color, as the shadcn export, in both modes and gamuts", () => {
  for (const against of ["light text", "dark text"] as const) {
    // Only the palettes of the foreground: brand and neutral. Copies of brand fill the other roles of the export.
    const config = { palettes: { brand: { color: "#ffc53d" }, neutral: defaultConfig.palettes.neutral! }, categories: { ...radixCategories, solid: { ...radixCategories.solid!, limits: [{ against, min: 1 }] } } };
    const each = withCopies(definePalette(config));
    const css = toShadcn(each);
    const p3 = css.slice(css.indexOf("@supports"));
    const roles = previewRoles(each)!;
    for (const [mode, selector] of [["light", ":root, .light"], ["dark", ".dark"]] as const) {
      expect(themeTokens(roles, mode, "srgb")["--primary-foreground"]).toBe(against === "light text" ? "#ffffff" : "#202020");
      expect(themeTokens(roles, mode, "srgb")["--primary-foreground"]).toBe(exported(css, selector)["--primary-foreground"]);
      expect(themeTokens(roles, mode, "p3")["--primary-foreground"]).toBe(exported(p3, selector)["--primary-foreground"]);
    }
  }
});

test("each semantic role and chart color has its variables", () => {
  const tokens = themeTokens(previewRoles(result)!, "dark", "p3");
  expect(tokens["--pv-warning-solid"]).toMatch(/^color\(display-p3/);
  expect(tokens["--pv-negative-text"]).toBeDefined();
  expect(tokens["--pv-chart-5"]).toBeDefined();
  expect(tokens["--pv-chart-6"]).toBeUndefined();
});

test("one palette is enough for a preview", () => {
  const single = definePalette({ palettes: { brand: { color: "#3d63dd" } } });
  const roles = previewRoles(single)!;
  expect(roles).toMatchObject({ neutral: { name: "brand" }, primary: { name: "brand" }, semantic: {} });
  expect(roles.charts.map((p) => p.name)).toEqual(["brand"]);
  expect(themeTokens(roles, "light", "srgb")["--background"]).toMatch(/^#/);
});

test("without chart palettes, the other color palettes are the chart colors", () => {
  const some = definePalette({ palettes: { brand: { color: "#3d63dd" }, neutral: neutral.pure(), teal: { color: "#12a594" }, ...semantics.classic() } });
  expect(previewRoles(some)!.charts.map((p) => p.name)).toEqual(["teal", "warning", "positive", "info"]);
});

test("no palette gives no roles", () => {
  expect(previewRoles({ palettes: [], diagnostics: [], contexts: {}, categories: {} } satisfies PaletteResult)).toBeNull();
});

test("a shape without a category uses the nearest step", () => {
  const charts = definePalette({ palettes: { series: categorical(2) } });
  const steps = charts.palettes[0]!.scales.light!.srgb;
  expect(pickStep(steps, "solid", "first").category).toBe("solid");
  expect(pickStep(steps, "solid", "second").category).toBe("solid");
  expect(pickStep(steps, "border", "last").category).toBe("solid");
  expect(pickStep(steps, "background", "first").category).toBe("solid");
  expect(pickStep(steps, "text", "last").category).toBe("text");
  expect(() => themeTokens(previewRoles(charts)!, "light", "srgb")).not.toThrow();
});

test("palettes without steps fill no role", () => {
  const none = { background: 0, component: 0, border: 0, solid: 0, text: 0 };
  expect(previewRoles(definePalette({ shape: none, palettes: { brand: { color: "#3d63dd" } } }))).toBeNull();
  const some = definePalette({ palettes: { empty: { color: "#e5484d", shape: none }, brand: { color: "#3d63dd" } } });
  expect(previewRoles(some)!.primary.name).toBe("brand");
});

describe("chosen roles", () => {
  const names = (selection: ReturnType<typeof selectRoles>) => ({
    primary: selection.primary?.name,
    neutral: selection.neutral?.name,
    destructive: selection.destructive?.name,
    charts: selection.charts.map((p) => p.name),
  });
  const series = ["distinct-1", "distinct-2", "distinct-3", "distinct-4", "distinct-5"];

  test("without a choice, the roles are the defaults of toShadcn", () => {
    const selection = selectRoles(result);
    expect(names(selection)).toEqual({ primary: "brand", neutral: "neutral", destructive: "negative", charts: series });
    expect(toShadcn(result, exportRoles(selection))).toBe(toShadcn(result));
  });

  test("a chosen role replaces the default, and the other defaults follow as in toShadcn", () => {
    const selection = selectRoles(result, { primary: "distinct-1", destructive: "warning" });
    // The primary and the destructive palette are not chart colors by default.
    expect(names(selection)).toEqual({
      primary: "distinct-1",
      neutral: "neutral",
      destructive: "warning",
      charts: ["distinct-2", "distinct-3", "distinct-4", "distinct-5", "brand"],
    });
    expect(toShadcn(result, exportRoles(selection))).toBe(toShadcn(result, { primary: "distinct-1", destructive: "warning" }));
  });

  test("the preview shows the chosen roles, as the shadcn export", () => {
    const choice = { primary: "positive", neutral: "brand", destructive: "warning", charts: ["info", "brand", "distinct-2", "negative", "distinct-1"] };
    const roles = previewRoles(result, choice)!;
    expect(roles.semantic.negative!.name).toBe("warning");
    const css = toShadcn(result, exportRoles(selectRoles(result, choice)));
    expect(css).toBe(toShadcn(result, choice));
    for (const [mode, selector] of [["light", ":root, .light"], ["dark", ".dark"]] as const) {
      const tokens: Record<string, string> = themeTokens(roles, mode, "srgb");
      expect(roles.charts).toHaveLength(5);
      roles.charts.forEach((_, i) => (tokens[`--chart-${i + 1}`] = tokens[`--pv-chart-${i + 1}`]!));
      for (const [name, value] of Object.entries(exported(css, selector))) {
        if (name.startsWith("--sidebar-primary") || name === "--sidebar-ring") continue;
        expect(tokens[name], `${name} in ${mode}`).toBe(value);
      }
    }
  });

  test("a role that names a palette that is not there uses the default", () => {
    const selection = selectRoles(result, { primary: "gone", neutral: "gone", destructive: "gone", charts: ["distinct-1", "gone", "distinct-3", "distinct-4", "distinct-5"] });
    expect(names(selection)).toEqual(names(selectRoles(result)));
    expect(previewRoles(result, { primary: "gone" })!.primary.name).toBe("brand");
  });

  test("a palette without steps fills no role", () => {
    const none = { background: 0, component: 0, border: 0, solid: 0, text: 0 };
    const some = definePalette({ palettes: { empty: { color: "#e5484d", shape: none }, brand: { color: "#3d63dd" } } });
    expect(selectRoles(some, { primary: "empty" }).primary!.name).toBe("brand");
  });

  test("a role without a palette stays empty, and the export gives the engine message", () => {
    const single = definePalette({ palettes: { brand: { color: "#3d63dd" } } });
    const selection = selectRoles(single);
    expect(names(selection)).toEqual({ primary: "brand", neutral: undefined, destructive: undefined, charts: [] });
    expect(() => toShadcn(single, exportRoles(selection))).toThrow(/needs a destructive palette/);
  });

  test("the same chart palette twice gives the engine message", () => {
    const choice = chooseChart(result, {}, 1, "distinct-1");
    expect(choice).toEqual({ charts: ["distinct-1", "distinct-1", "distinct-3", "distinct-4", "distinct-5"] });
    expect(() => toShadcn(result, exportRoles(selectRoles(result, choice)))).toThrow(/must be 5 different palettes/);
  });

  test("a choice that is the default is not kept", () => {
    const chosen = chooseRole(result, {}, "primary", "info");
    expect(chosen).toEqual({ primary: "info" });
    expect(chooseRole(result, chosen, "primary", "brand")).toEqual({});
    expect(chooseRole(result, {}, "neutral", "neutral")).toEqual({});
    const charts = chooseChart(result, { neutral: "brand" }, 4, "info");
    expect(charts).toEqual({ neutral: "brand", charts: ["distinct-1", "distinct-2", "distinct-3", "distinct-4", "info"] });
    expect(chooseChart(result, charts, 4, "distinct-5")).toEqual({ neutral: "brand" });
  });

  test("a chart can fill the first empty place", () => {
    const few = definePalette({ palettes: { brand: { color: "#3d63dd" }, neutral: neutral.pure(), ...semantics.classic() } });
    expect(selectRoles(few).charts.map((p) => p.name)).toEqual(["warning", "positive", "info"]);
    const four = chooseChart(few, {}, 3, "brand");
    expect(four).toEqual({ charts: ["warning", "positive", "info", "brand"] });
    expect(chooseChart(few, four, 4, "negative").charts).toEqual(["warning", "positive", "info", "brand", "negative"]);
  });

  test("a renamed palette keeps its roles", () => {
    const choice = { primary: "teal", neutral: "gray", charts: ["distinct-1", "distinct-2", "teal", "distinct-4", "distinct-5"] };
    expect(renameRoles(choice, "teal", "sea", false)).toEqual({ primary: "sea", neutral: "gray", charts: ["distinct-1", "distinct-2", "sea", "distinct-4", "distinct-5"] });
    // The palettes of a count have the name of their source and a number.
    expect(renameRoles(choice, "distinct", "data", true).charts).toEqual(["data-1", "data-2", "teal", "data-4", "data-5"]);
    expect(renameRoles({}, "teal", "sea", false)).toEqual({});
    // A palette without a count does not take along another palette whose name has a number.
    expect(renameRoles({ primary: "teal-2" }, "teal", "sea", false)).toEqual({ primary: "teal-2" });
  });
});

describe("exportCode", () => {
  test("the formats of Export", () => {
    expect(exportFormats.map((f) => f.id)).toEqual(["css", "tailwind", "shadcn", "json"]);
  });

  test.each([
    ["css", toCss(result)],
    ["tailwind", toTailwind(result)],
    ["shadcn", toShadcn(result, exportRoles(selectRoles(result)))],
    ["json", toJson(defaultConfig)],
  ] as const)("%s gives the code of the engine", (format, code) => {
    expect(exportCode(format, defaultConfig, result, {})).toBe(code);
  });

  test("shadcn uses the chosen roles", () => {
    expect(exportCode("shadcn", defaultConfig, result, { primary: "neutral" })).toBe(toShadcn(result, exportRoles(selectRoles(result, { primary: "neutral" }))));
  });

  test("shadcn without a palette for a role gives the error of the engine", () => {
    const brandOnly = { palettes: { brand: { color: "#3d63dd" } } };
    expect(() => exportCode("shadcn", brandOnly, definePalette(brandOnly), {})).toThrow(/needs a destructive palette/);
  });
});
