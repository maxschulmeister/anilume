import { describe, expect, test } from "vitest";
import { categorical, definePalette, fix, relate, semantics, spread, withinRange } from "../src/index.ts";

const hueGap = (a: number, b: number) => {
  const d = Math.abs(((a - b) % 360 + 360) % 360);
  return Math.min(d, 360 - d);
};

describe("palette-relative hue exclusions", () => {
  test("a spread hue avoids an existing palette by ±within degrees and follows it when it moves", () => {
    const run = (brandHue: number) =>
      definePalette({
        palettes: {
          brand: { hue: fix(brandHue), chroma: fix(0.18), lightness: fix(0.58) },
          distinct: { count: 5, hue: spread(undefined, { exclude: [{ palette: "brand", within: 30 }] }), shape: { solid: 1 } },
        },
      });

    for (const h of [10, 140, 267, 355]) {
      const res = run(h);
      const distinct = res.palettes.filter((p) => p.source === "distinct");
      expect(distinct).toHaveLength(5);
      for (const p of distinct) {
        expect(hueGap(p.solid.h, h), `brand ${h}° vs ${p.name} ${p.solid.h}°`).toBeGreaterThanOrEqual(30 - 1e-6);
      }
    }
  });

  test("works alongside fixed ranges and when excluding other spread palettes without shifting those palettes", () => {
    const base = {
      brand: { color: "#3d63dd" },
      ...semantics.classic(),
    };
    const withoutDistinct = definePalette({ palettes: base });
    const withDistinct = definePalette({
      palettes: {
        ...base,
        distinct: {
          ...categorical(5),
          hue: spread(undefined, {
            exclude: [
              { palette: "brand", within: 25 },
              { palette: "positive", within: 25 },
              { palette: "negative", within: 25 },
              { palette: "warning", within: 10 },
              { palette: "info", within: 10 },
              [175, 195],
            ],
          }),
        },
      },
    });

    // Excluding a single spread palette from a counted palette must not alter the single palettes.
    for (const p of withoutDistinct.palettes) {
      const after = withDistinct.palettes.find((q) => q.name === p.name)!;
      expect(after.solid.h).toBeCloseTo(p.solid.h, 6);
    }

    const hueOf = (name: string) => withDistinct.palettes.find((p) => p.name === name)!.solid.h;
    const distinct = withDistinct.palettes.filter((p) => p.source === "distinct");
    expect(distinct).toHaveLength(5);
    for (const p of distinct) {
      expect(hueGap(p.solid.h, hueOf("brand"))).toBeGreaterThanOrEqual(25 - 1e-6);
      expect(hueGap(p.solid.h, hueOf("positive"))).toBeGreaterThanOrEqual(25 - 1e-6);
      expect(hueGap(p.solid.h, hueOf("negative"))).toBeGreaterThanOrEqual(25 - 1e-6);
      expect(hueGap(p.solid.h, hueOf("warning"))).toBeGreaterThanOrEqual(10 - 1e-6);
      expect(hueGap(p.solid.h, hueOf("info"))).toBeGreaterThanOrEqual(10 - 1e-6);
      expect(p.solid.h > 175 && p.solid.h < 195).toBe(false);
    }
  });

  test("can exclude a palette with a count (avoids every member)", () => {
    const res = definePalette({
      palettes: {
        series: { count: 3, hue: spread(), shape: { solid: 1 } },
        accent: { hue: spread(undefined, { exclude: [{ palette: "series", within: 20 }] }), shape: { solid: 1 } },
      },
    });
    const series = res.palettes.filter((p) => p.source === "series");
    const accent = res.palettes.find((p) => p.name === "accent")!;
    for (const s of series) {
      expect(hueGap(accent.solid.h, s.solid.h)).toBeGreaterThanOrEqual(20 - 1e-6);
    }
  });

  test("single palette excluding another single spread palette stays outside its zone", () => {
    const res = definePalette({
      palettes: {
        a: { hue: spread([0, 90]), shape: { solid: 1 } },
        b: { hue: spread([0, 90], { exclude: [{ palette: "a", within: 25 }] }), shape: { solid: 1 } },
      },
    });
    const a = res.palettes.find((p) => p.name === "a")!;
    const b = res.palettes.find((p) => p.name === "b")!;
    expect(hueGap(a.solid.h, b.solid.h)).toBeGreaterThanOrEqual(25 - 1e-6);
  });

  test("succeeds when an earlier stage's initial midpoint temporarily covers a later stage's hue span", () => {
    // status starts at midpoint 45°, which ±45° covers [0, 80], but brand at 45° pushes status away during Stage 0.
    const res = definePalette({
      palettes: {
        brand: { hue: fix(45), chroma: fix(0.18), lightness: fix(0.58), shape: { solid: 1 } },
        status: { hue: spread([0, 90]), shape: { solid: 1 } },
        chart: {
          count: 2,
          hue: spread([0, 80], { exclude: [{ palette: "status", within: 45 }] }),
          shape: { solid: 1 },
        },
      },
    });
    const status = res.palettes.find((p) => p.name === "status")!;
    const chart = res.palettes.filter((p) => p.source === "chart");
    expect(chart).toHaveLength(2);
    for (const c of chart) expect(hueGap(c.solid.h, status.solid.h)).toBeGreaterThanOrEqual(45 - 1e-6);
  });

  test("succeeds when a same-stage dynamic exclusion starts at an infeasible initial midpoint", () => {
    // a starts at 45°, which ±45° covers all of b's [0, 80], so coordinate search must skip infeasible trials and move a.
    const res = definePalette({
      palettes: {
        a: { hue: spread([0, 90]), shape: { solid: 1 } },
        b: { hue: spread([0, 80], { exclude: [{ palette: "a", within: 45 }] }), shape: { solid: 1 } },
      },
    });
    const a = res.palettes.find((p) => p.name === "a")!;
    const b = res.palettes.find((p) => p.name === "b")!;
    expect(hueGap(a.solid.h, b.solid.h)).toBeGreaterThanOrEqual(45 - 1e-6);
  });

  test("a counted palette declared first still solves after a single palette it relates to", () => {
    const first = definePalette({
      palettes: {
        chart: { count: 3, hue: spread(), chroma: relate("brand"), shape: { solid: 1 } },
        brand: { hue: fix(250), chroma: spread([0.08, 0.2]), lightness: fix(0.55), shape: { solid: 1 } },
        muted: { hue: fix(250), chroma: fix(0.08), lightness: fix(0.55), shape: { solid: 1 } },
      },
    });
    const second = definePalette({
      palettes: {
        brand: { hue: fix(250), chroma: spread([0.08, 0.2]), lightness: fix(0.55), shape: { solid: 1 } },
        muted: { hue: fix(250), chroma: fix(0.08), lightness: fix(0.55), shape: { solid: 1 } },
        chart: { count: 3, hue: spread(), chroma: relate("brand"), shape: { solid: 1 } },
      },
    });
    const chartHues = (r: typeof first) => r.palettes.filter((p) => p.source === "chart").map((p) => p.solid.h);
    expect(chartHues(first)).toEqual(chartHues(second));
  });

  test("validation catches unknown palette, self-exclusion, bad within, cycles, and empty remaining hues", () => {
    expect(() =>
      definePalette({ palettes: { a: { hue: spread(undefined, { exclude: [{ palette: "missing", within: 20 }] }) } } }),
    ).toThrow('unknown palette "missing"');

    expect(() =>
      definePalette({ palettes: { a: { hue: spread(undefined, { exclude: [{ palette: "a", within: 20 }] }) } } }),
    ).toThrow("cannot exclude itself");

    expect(() =>
      definePalette({
        palettes: {
          brand: { color: "#3d63dd" },
          a: { hue: spread(undefined, { exclude: [{ palette: "brand", within: -5 }] }) },
        },
      }),
    ).toThrow("between 0 and 180");

    expect(() =>
      definePalette({
        palettes: {
          brand: { color: "#3d63dd" },
          a: { hue: spread(undefined, { exclude: [{ palette: "brand", within: 200 }] }) },
        },
      }),
    ).toThrow("between 0 and 180");

    expect(() =>
      definePalette({
        palettes: {
          brand: { color: "#3d63dd" },
          a: { hue: spread(undefined, { exclude: [{ palette: "brand", within: 180 }] }) },
        },
      }),
    ).toThrow("excludes all of its hues");

    expect(() =>
      definePalette({
        palettes: {
          a: { hue: spread(undefined, { exclude: [{ palette: "b", within: 20 }] }) },
          b: { hue: spread(undefined, { exclude: [{ palette: "a", within: 20 }] }) },
        },
      }),
    ).toThrow("form a cycle");

    expect(() =>
      definePalette({
        palettes: {
          a: { hue: relate("b") },
          b: { hue: spread(undefined, { exclude: [{ palette: "a", within: 20 }] }) },
        },
      }),
    ).toThrow("form a cycle");
  });

  test("withinRange covers ±within around a hue, handling 0, 180, and 360 boundaries cleanly", () => {
    expect(withinRange(200, 25)).toEqual([175, 225]);
    expect(withinRange(10, 25)).toEqual([345, 35]);
    expect(withinRange(350, 10)).toEqual([340, 360]);
    expect(withinRange(-10, 10)).toEqual([340, 360]);
    expect(withinRange(0, 0)).toEqual([0, 0]);
    expect(withinRange(90, 0)).toEqual([90, 90]);
    expect(withinRange(90, 180)).toEqual([0, 360]);
  });
});
