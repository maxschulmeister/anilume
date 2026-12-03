import { applyFix, definePalette, neutral, radixCategories, semantics, spread, type Config, type Limit, type Step } from "@color/engine";
import { describe, expect, test } from "vitest";
import { defaultConfig } from "../src/lib/defaults.ts";
import { columnsOf, labelOf, linesOf, problemsOf, type Cell } from "../src/lib/table.ts";

const result = definePalette(defaultConfig);

describe("the columns", () => {
  test("each category is a column; its width is its range on the ladder", () => {
    const columns = columnsOf(defaultConfig);
    expect(columns.map((c) => [c.name, c.cells, c.count])).toEqual([
      ["background", 2, 2],
      ["component", 3, 3],
      ["border", 3, 3],
      ["solid", 2, 2],
      ["text", 2, 2],
    ]);
  });

  test("the columns go from light to dark: by the start of the range", () => {
    const config: Config = { ...defaultConfig, categories: { text: radixCategories.text!, background: radixCategories.background!, solid: radixCategories.solid! } };
    expect(columnsOf(config).map((c) => c.name)).toEqual(["background", "solid", "text"]);
  });

  test("a category without steps in the shared shape has the count 0", () => {
    const config: Config = { ...defaultConfig, shape: { background: 2, component: 3, border: 3, solid: 2 } };
    expect(columnsOf(config).at(-1)).toMatchObject({ name: "text", count: 0 });
  });
});

describe("the lines: one for each color", () => {
  const lines = linesOf(defaultConfig, result, "light", "srgb");

  test("one line for each color, in the order of the config; a count gives a line for each of its colors", () => {
    expect(lines.map((l) => l.name)).toEqual(["brand", "neutral", "negative", "warning", "positive", "info", "distinct-1", "distinct-2", "distinct-3", "distinct-4", "distinct-5"]);
    expect(lines.filter((l) => l.isFirst).map((l) => l.source)).toEqual(["brand", "neutral", "negative", "warning", "positive", "info", "distinct"]);
  });

  test("the steps of a palette divide its column; the text steps show their contrast with the page", () => {
    const brand = lines[0]!;
    expect(brand.slots.map((column) => column.length)).toEqual([2, 3, 3, 2, 2]);
    expect(brand.slots.flat().map((cell) => cell?.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(brand.slots[4]!.map((cell) => cell?.label)).toEqual([expect.stringMatching(/^\d+\.\d$/), expect.stringMatching(/^\d+\.\d$/)]);
    expect(brand.slots[3]!.every((cell) => cell?.label === undefined)).toBe(true);
    expect(brand.hex).toBe("#3d63dd");
    expect(brand.isExact).toBe(true);
    expect(lines[1]!.isExact).toBe(false);
  });

  test("fewer steps than the shared number keep the width of a normal step, at the main step of the category", () => {
    const distinct = lines[6]!;
    expect(distinct.slots.map((column) => column.map((cell) => cell?.number ?? null))).toEqual([
      [null, null],
      [null, null, null],
      [null, null, null],
      [1, null],
      [2, null],
    ]);
    const darkMain: Config = { ...defaultConfig, categories: { ...radixCategories, text: { ...radixCategories.text!, main: 12 } } };
    const moved = linesOf(darkMain, definePalette(darkMain), "light", "srgb")[6]!;
    expect(moved.slots[4]!.map((cell) => cell?.number ?? null)).toEqual([null, 2]);
  });

  describe("a target on a text color: the steps show their contrast with that text, drawn in that text color", () => {
    // Only the brand: the tests read only its line.
    const withSolid = (limit: Limit): Config => ({
      palettes: { brand: defaultConfig.palettes.brand! },
      categories: { ...radixCategories, solid: { ...radixCategories.solid!, limits: [limit] } },
    });
    const solidCells = (config: Config, mode: "light" | "dark" = "light", each = definePalette(config)) => linesOf(config, each, mode, "srgb")[0]!.slots[3]! as Cell[];

    test("on light text: the WCAG contrast of white text, in white", () => {
      const cells = solidCells(withSolid({ against: "light text", min: 3 }));
      // The brand #3d63dd: white text on it is 5.21:1.
      expect(cells[0]).toMatchObject({ hex: "#3d63dd", label: "5.2", on: "light text", ink: "light", labelColor: "#ffffff" });
      expect(cells[1]!.label).toMatch(/^\d+\.\d$/);
    });

    test("on dark text: the contrast of the dark text, in the dark text color, in both modes", () => {
      const config = withSolid({ against: "dark text", min: 3 });
      const each = definePalette(config);
      for (const mode of ["light", "dark"] as const) {
        const [cell] = solidCells(config, mode, each);
        expect(cell).toMatchObject({ on: "dark text", ink: "dark", labelColor: "#202020" });
      }
      // #202020 on the brand #3d63dd is 3.12:1.
      expect(solidCells(config, "light", each)[0]!.label).toBe("3.1");
    });

    test("an APCA target on light text: the Lc value of white text", () => {
      expect(solidCells(withSolid({ against: "light text", min: 60, model: "apca" }))[0]!.label).toMatch(/^Lc \d+$/);
    });

    test("a label rounds down, as the problem text: 4.47 is 4.4, Lc 75.9 is Lc 75", () => {
      const step = { contrast: { wcag: 4.47, apca: -75.9 } } as Step;
      const column = (limit: Limit) => ({ ...columnsOf(defaultConfig)[4]!, limits: [limit] });
      expect(labelOf(column({ against: "page", min: 4.5 }), step)).toBe("4.4");
      expect(labelOf(column({ against: "page", min: 75, model: "apca" }), step)).toBe("Lc 75");
    });

    test("the text steps keep their contrast with the page", () => {
      const text = linesOf(withSolid({ against: "light text", min: 3 }), result, "light", "srgb")[0]!.slots[4]!;
      expect(text.map((cell) => cell?.on)).toEqual(["page", "page"]);
    });
  });

  test("before the first result, each color has a line with empty steps", () => {
    const empty = linesOf(defaultConfig, null, "light", "srgb");
    expect(empty.map((l) => l.name)).toEqual(["brand", "neutral", "negative", "warning", "positive", "info", "distinct"]);
    expect(empty[0]!.slots.map((column) => column.length)).toEqual([2, 3, 3, 2, 2]);
    expect(empty[0]!.slots.flat().every((cell) => cell === null)).toBe(true);
  });
});

describe("the problems", () => {
  test("the default colors have no problems", () => {
    expect(problemsOf(defaultConfig, result, "light")).toEqual({});
  });

  const override: Config = { palettes: { brand: { color: "#3d63dd", overrides: { light: { "11": "#6f8ae8" } } }, neutral: neutral.tinted("brand") } };

  test("a step below its contrast target: the message, the step, and the fixes in the words of the owner", () => {
    const problems = problemsOf(override, definePalette(override), "light");
    expect(Object.keys(problems)).toEqual(["brand"]);
    const [problem] = problems.brand!;
    expect(problem!.message).toBe("Step 11: 3.2:1, needs 4.5:1");
    expect(problem!.step).toBe(11);
    expect(problem!.fixes.map((f) => f.label)).toEqual(["Adjust step", "Accept 3.2:1"]);
  });

  test("the Accept label shows the value that its fix sets", () => {
    const [problem] = problemsOf(override, definePalette(override), "light").brand!;
    const accept = problem!.fixes[1]!;
    const [patch] = accept.fix.patches;
    expect(patch).toEqual({ path: ["categories", "text", "limits", "0", "min"], value: 3.24 });
    expect(accept.label).toBe("Accept 3.2:1");
  });

  test("a target in WCAG and a target in APCA: one value and one label for each", () => {
    const both: Config = { ...override, categories: { ...radixCategories, text: { ...radixCategories.text!, limits: [{ against: "page", min: 4.5 }, { against: "page", min: 75, model: "apca" }] } } };
    const [problem] = problemsOf(both, definePalette(both), "light").brand!;
    expect(problem!.message).toBe("Step 11: 3.2:1 and Lc 59, needs 4.5:1 and Lc 75");
    expect(problem!.fixes.map((f) => f.label)).toEqual(["Adjust step", "Accept 3.2:1 and Lc 59"]);
    expect(problem!.fixes[1]!.fix.patches.map((p) => p.value)).toEqual([3.24, 59.53]);
  });

  test("a fix that removes an override and lowers a target: the label names both", () => {
    const result = definePalette(override);
    const [diagnostic] = result.diagnostics.filter((d) => d.code === "contrast" && d.mode === "light");
    const mixed = {
      ...diagnostic!,
      fix: { label: "Remove the override; lower the limit", patches: [...diagnostic!.fix.patches, { path: ["categories", "text", "limits", "0", "min"], value: 3.9 }] },
    };
    const [problem] = problemsOf(override, { ...result, diagnostics: [mixed] }, "light").brand!;
    expect(problem!.fixes[0]!.label).toBe("Adjust step and accept 3.9:1");
  });

  test("each fix removes its problem", () => {
    const [problem] = problemsOf(override, definePalette(override), "light").brand!;
    for (const { fix } of problem!.fixes) {
      const next = applyFix(override, fix);
      expect(problemsOf(next, definePalette(next), "light")).toEqual({});
    }
  });

  test("a problem of the other mode says its mode and marks no step of the shown mode", () => {
    const [problem] = problemsOf(override, definePalette(override), "dark").brand!;
    expect(problem!.message).toBe("Light mode, step 11: 3.2:1, needs 4.5:1");
    expect(problem!.step).toBeUndefined();
  });

  test("two colors that look the same: the problem shows under the second color", () => {
    const near: Config = { palettes: { brand: { color: "#3d63dd" }, info: { hue: { rule: "fix", value: 262 } } } };
    const problems = problemsOf(near, definePalette(near), "light");
    expect(Object.keys(problems)).toEqual(["info"]);
    const [problem] = problems.info!;
    expect(problem!.message).toBe("Looks like brand.");
    expect(problem!.fixes.map((f) => f.label)).toEqual(["Adjust color", "Accept the difference"]);
    // Accept sets the minimum to the distance that the engine measured.
    const distance = definePalette(near).diagnostics.find((d) => d.code === "distance")!.distance!;
    expect(problem!.fixes[1]!.fix.patches).toEqual([{ path: ["distance", "minimum"], value: Math.floor(distance) }]);
    expect(problem!.step).toBe(9);
    for (const { fix } of problem!.fixes) {
      const next = applyFix(near, fix);
      expect(problemsOf(next, definePalette(next), "light").info ?? []).not.toContainEqual(expect.objectContaining({ message: "Looks like brand." }));
    }
  });

  test("a fix that only lowers the target is the Accept fix, not a second one", () => {
    // No color reaches 22:1 on the page.
    const config: Config = { palettes: { warning: semantics.classic().warning }, categories: { ...radixCategories, text: { ...radixCategories.text!, limits: [{ against: "page", min: 22 }] } } };
    const problems = Object.values(problemsOf(config, definePalette(config), "light")).flat();
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) expect(problem.fixes.map((f) => f.label)).toEqual([expect.stringMatching(/^Accept \d+\.\d:1$/)]);
  });

  test("an exact color below the target of its category: Adjust color", () => {
    const config: Config = { palettes: { brand: { color: "#3d63dd" } }, categories: { ...radixCategories, solid: { ...radixCategories.solid!, limits: [{ against: "page", min: 7 }] } } };
    const [problem] = problemsOf(config, definePalette(config), "light").brand!;
    expect(problem!.message).toBe("Step 9: 5.2:1, needs 7:1");
    // The target is the same in both modes: Accept takes the smaller contrast, of dark mode, and removes both problems.
    expect(problem!.fixes.map((f) => f.label)).toEqual(["Adjust color", "Accept 3.6:1"]);
    const next = applyFix(config, problem!.fixes[1]!.fix);
    expect(problemsOf(next, definePalette(next), "light")).toEqual({});
    const adjusted = applyFix(config, problem!.fixes[0]!.fix);
    expect(problemsOf(adjusted, definePalette(adjusted), "light")).toEqual({});
  });

  test("an exact color below a target on light text: its contrast with white text, Adjust color and Accept", () => {
    const config: Config = { palettes: { brand: { color: "#f76b15" } }, categories: { ...radixCategories, solid: { ...radixCategories.solid!, limits: [{ against: "light text", min: 4.5 }] } } };
    const each = definePalette(config);
    const [problem] = problemsOf(config, each, "light").brand!;
    // White text on Radix orange #f76b15 is 2.97:1.
    expect(problem!.message).toBe("Step 9: 2.9:1, needs 4.5:1 on light text");
    expect(problem!.fixes.map((f) => f.label)).toEqual(["Adjust color", "Accept 2.9:1"]);
    // The cell label rounds down as the problem text does.
    expect(linesOf(config, each, "light", "srgb")[0]!.slots[3]![0]!.label).toBe("2.9");
    for (const { fix } of problem!.fixes) {
      const next = applyFix(config, fix);
      expect(problemsOf(next, definePalette(next), "light")).toEqual({});
    }
  });

  test("a hue that excludes ranges is a normal line", () => {
    const config: Config = { palettes: { a: { hue: spread(undefined, { exclude: [[15, 45]] }) } } };
    expect(linesOf(config, definePalette(config), "dark", "p3")).toHaveLength(1);
  });
});
