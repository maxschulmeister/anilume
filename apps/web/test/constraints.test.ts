import { categorical, fix, neutral, relate, semantics, spread, type Config } from "@color/engine";
import { describe, expect, test } from "vitest";
import { formatRule, hueName, parseRule, summaryOf } from "../src/lib/constraints.ts";

const config: Config = { palettes: { brand: { color: "#3d63dd" }, neutral: neutral.tinted("brand"), distinct: categorical(5) } };

describe("the text of a rule", () => {
  test("a value, a range, a follow and Auto", () => {
    expect(formatRule("hue", fix(267))).toBe("267°");
    expect(formatRule("hue", spread([70, 80]))).toBe("70–80°");
    expect(formatRule("hue", spread())).toBe("Auto");
    // Only excluded ranges: the same text as in the summary.
    expect(formatRule("hue", spread(undefined, { exclude: [[350, 40], [215, 300]] }))).toBe("not red, blue");
    expect(formatRule("hue", spread([70, 80], { exclude: [[350, 40]] }))).toBe("70–80°");
    expect(formatRule("hue", relate("brand", { offset: 30 }))).toBe("brand + 30°");
    expect(formatRule("hue", relate("brand", { offset: -30 }))).toBe("brand − 30°");
    expect(formatRule("chroma", fix(0.192))).toBe("48%");
    expect(formatRule("chroma", relate("brand", { factor: 0.1 }))).toBe("brand × 0.1");
    expect(formatRule("lightness", spread([0.45, 0.85]))).toBe("45–85%");
    expect(formatRule("lightness", undefined)).toBe("Auto");
  });

  test("a color with one exact value shows the values of its solid step, as whole numbers", () => {
    const solid = { l: 0.543, c: 0.191, h: 266.8 };
    expect(formatRule("hue", undefined, solid)).toBe("267°");
    expect(formatRule("chroma", undefined, solid)).toBe("48%");
    expect(formatRule("lightness", undefined, solid)).toBe("54%");
  });
});

describe("the text of a field gives a rule", () => {
  const parse = (property: "hue" | "chroma" | "lightness", text: string, current?: Parameters<typeof parseRule>[4]) => parseRule(property, text, config, "accent", current);

  test("a value", () => {
    expect(parse("hue", "267")).toEqual({ ok: true, rule: fix(267) });
    expect(parse("hue", "267°")).toEqual({ ok: true, rule: fix(267) });
    expect(parse("hue", "360")).toEqual({ ok: true, rule: fix(0) });
    expect(parse("chroma", "48%")).toEqual({ ok: true, rule: fix(0.192) });
    expect(parse("lightness", "54")).toEqual({ ok: true, rule: fix(0.54) });
  });

  test("a range; a hue range keeps its excluded ranges", () => {
    expect(parse("hue", "70–80°")).toEqual({ ok: true, rule: spread([70, 80]) });
    expect(parse("hue", "330-30")).toEqual({ ok: true, rule: spread([330, 30]) });
    expect(parse("hue", "70-80", spread(undefined, { exclude: [[15, 45]] }))).toEqual({ ok: true, rule: spread([70, 80], { exclude: [[15, 45]] }) });
    expect(parse("chroma", "20–40%")).toEqual({ ok: true, rule: spread([0.08, 0.16]) });
  });

  test("a hue range has a width from 5° to 355°, as on the strip", () => {
    for (const text of ["100–101", "100–100", "0–360", "358–2"]) expect(parse("hue", text)).toMatchObject({ ok: false, message: "Make the range from 5° to 355° wide." });
    expect(parse("hue", "358–3")).toEqual({ ok: true, rule: spread([358, 3]) });
    // Saturation and lightness have no smallest width.
    expect(parse("chroma", "20–21")).toMatchObject({ ok: true });
  });

  test("a color to follow", () => {
    expect(parse("hue", "brand")).toEqual({ ok: true, rule: relate("brand") });
    expect(parse("hue", "brand + 30")).toEqual({ ok: true, rule: relate("brand", { offset: 30 }) });
    expect(parse("hue", "brand − 30°")).toEqual({ ok: true, rule: relate("brand", { offset: -30 }) });
    expect(parse("chroma", "brand × 0.5")).toEqual({ ok: true, rule: relate("brand", { factor: 0.5 }) });
  });

  test("empty or Auto: the app selects the value; a hue stays free with its excluded ranges", () => {
    expect(parse("chroma", "")).toEqual({ ok: true, rule: undefined });
    expect(parse("lightness", "Auto")).toEqual({ ok: true, rule: undefined });
    expect(parse("hue", "")).toEqual({ ok: true, rule: spread() });
    expect(parse("hue", "auto", spread([1, 2], { exclude: [[15, 45]] }))).toEqual({ ok: true, rule: spread(undefined, { exclude: [[15, 45]] }) });
  });

  test("a hue name is the range of that name; the name of that range is the same name", () => {
    expect(parse("hue", "red")).toEqual({ ok: true, rule: spread([5, 40]) });
    expect(parse("hue", "Blue")).toEqual({ ok: true, rule: spread([217.5, 275]) });
    expect(parse("hue", "pink")).toEqual({ ok: true, rule: spread([322.5, 5]) });
    expect(parse("hue", "green", spread(undefined, { exclude: [[15, 45]] }))).toEqual({ ok: true, rule: spread([120, 165], { exclude: [[15, 45]] }) });
    for (const name of ["red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"]) {
      const parsed = parse("hue", name);
      expect(parsed.ok && parsed.rule?.rule === "spread" && hueName(parsed.rule.range!)).toBe(name);
    }
  });

  test("“not” and hue names exclude the ranges of these names; the included range stays", () => {
    expect(parse("hue", "not red, blue")).toEqual({ ok: true, rule: spread(undefined, { exclude: [[5, 40], [217.5, 275]] }) });
    expect(parse("hue", "not yellow", spread([60, 200], { exclude: [[1, 2]] }))).toEqual({ ok: true, rule: spread([60, 200], { exclude: [[75, 120]] }) });
    expect(parse("hue", "not red, brown")).toMatchObject({ ok: false, message: expect.stringMatching(/red, orange, yellow/) });
  });

  test("a name in “not” is each excluded range of the color with that name; the text of a rule gives the same rule", () => {
    // Two ranges have the name red; they are not the range of the name.
    const current = spread(undefined, { exclude: [[355, 20], [25, 40], [215, 300]] });
    expect(formatRule("hue", current)).toBe("not red, blue");
    expect(parse("hue", formatRule("hue", current), current)).toEqual({ ok: true, rule: current });
    expect(parse("hue", "not blue, green", current)).toEqual({ ok: true, rule: spread(undefined, { exclude: [[215, 300], [120, 165]] }) });
  });

  test("“not” formats and parses palette exclusions, keeping existing distances on round-trip", () => {
    const current = spread(undefined, { exclude: [{ palette: "brand", within: 25 }, [15, 45]] });
    expect(formatRule("hue", current)).toBe("not brand, red");
    expect(summaryOf({ ...categorical(5), hue: current })).toBe("× 5 · not brand, red");
    expect(parseRule("hue", formatRule("hue", current), config, "distinct", current)).toEqual({ ok: true, rule: current });
    expect(parseRule("hue", "not brand ±30, blue", config, "distinct")).toEqual({
      ok: true,
      rule: spread(undefined, { exclude: [{ palette: "brand", within: 30 }, [217.5, 275]] }),
    });
    expect(parseRule("hue", "not brand", config, "distinct")).toEqual({
      ok: true,
      rule: spread(undefined, { exclude: [{ palette: "brand", within: 20 }] }),
    });
    expect(parseRule("hue", "not distinct", config, "distinct")).toMatchObject({ ok: false, message: expect.stringMatching(/cannot exclude itself/) });
    expect(parseRule("hue", "not ,", config, "distinct")).toMatchObject({ ok: false });
    expect(parseRule("hue", "not constructor", config, "distinct")).toMatchObject({ ok: false });
    expect(parseRule("hue", "not brand ±10, brand ±30", config, "distinct")).toEqual({
      ok: true,
      rule: spread(undefined, { exclude: [{ palette: "brand", within: 30 }] }),
    });
  });

  test("a color with the name of a hue: the field follows the color", () => {
    expect(parseRule("hue", "red", { palettes: { red: { color: "#e54e27" }, accent: { hue: spread() } } }, "accent")).toEqual({ ok: true, rule: relate("red") });
  });

  test("a bad text gives an instruction", () => {
    expect(parse("hue", "blue-ish")).toMatchObject({ ok: false, message: expect.stringMatching(/no color “blue-ish”/) });
    expect(parse("hue", "brand × 2")).toMatchObject({ ok: false });
    expect(parse("hue", "distinct")).toMatchObject({ ok: false, message: expect.stringMatching(/more than one color/) });
    expect(parseRule("hue", "accent", { palettes: { accent: { hue: spread() } } }, "accent")).toMatchObject({ ok: false });
    expect(parse("chroma", "120")).toMatchObject({ ok: false, message: expect.stringMatching(/0 to 100%/) });
    expect(parse("lightness", "80–20")).toMatchObject({ ok: false });
    expect(parse("hue", "%%")).toMatchObject({ ok: false });
  });
});

describe("the summary under the name", () => {
  test("the starting values of the design", () => {
    expect(summaryOf({ color: "#3d63dd" })).toBe("Exact");
    expect(summaryOf(neutral.tinted("brand"))).toBe("Follows brand");
    expect(summaryOf(semantics.classic().negative)).toBe("Hue 15–35°");
    expect(summaryOf({ ...categorical(5), hue: spread(undefined, { exclude: [[15, 45], [230, 270]] }) })).toBe("× 5 · not red, blue");
    expect(summaryOf({ hue: spread() })).toBe("Auto");
    expect(summaryOf({ hue: fix(267) })).toBe("Hue 267°");
    expect(summaryOf({ hue: relate("brand", { offset: 30 }) })).toBe("Follows brand + 30°");
  });

  test("a color with a free hue and a fixed saturation or lightness shows those values, not Auto", () => {
    expect(summaryOf({ hue: spread(), chroma: fix(0.192) })).toBe("Saturation 48%");
    expect(summaryOf({ hue: spread(), lightness: fix(0.6) })).toBe("Lightness 60%");
    expect(summaryOf({ hue: spread(), chroma: fix(0.04), lightness: spread([0.5, 0.7]) })).toBe("Saturation 10% · Lightness 50–70%");
    expect(summaryOf({ ...categorical(5), lightness: fix(0.6) })).toBe("× 5 · Lightness 60%");
  });

  test("the name of a hue range comes from its middle, also past 360", () => {
    expect(hueName([15, 45])).toBe("red");
    expect(hueName([230, 270])).toBe("blue");
    expect(hueName([350, 50])).toBe("red");
    expect(hueName([130, 160])).toBe("green");
  });
});
