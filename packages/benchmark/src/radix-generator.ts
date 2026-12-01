/*
 * Port of the Radix custom color generator, used as the benchmark baseline.
 * Source: https://github.com/radix-ui/website, components/generate-radix-colors.tsx
 *
 * MIT License. Copyright (c) 2024 WorkOS.
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this
 * software and associated documentation files (the "Software"), to deal in the Software
 * without restriction, including without limitation the rights to use, copy, modify,
 * merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to the following
 * conditions: The above copyright notice and this permission notice shall be included
 * in all copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 *
 * Changes from the original: the reference scales come from the generator input, so
 * the benchmark can hold one scale out. Only the scale steps are made; alpha, surface
 * and contrast colors are left out. The logic of each step is unchanged. The original pins
 * colorjs.io 0.5.2; this port uses 0.7.1, which gives the same output in the tests.
 */
import type { Mode, ReferenceBase } from "@color/engine";
import BezierEasing from "bezier-easing";
import Color from "colorjs.io";
import type { Generator } from "./generator.ts";

type Scale = Color[];

const toCss = (color: Color) => color.toString({ precision: 17 });

// Parsed reference steps, shared between calls. The generator only reads them.
const parsed = new Map<string, Color>();
function parse(step: string): Color {
  let color = parsed.get(step);
  if (!color) {
    color = new Color(step).to("oklch");
    parsed.set(step, color);
  }
  return color;
}

function toScales(base: ReferenceBase, mode: Mode, kind?: "gray") {
  return Object.fromEntries(
    base.scales
      .filter((scale) => kind === undefined || scale.kind === kind)
      .map((scale) => {
        const steps = scale[mode];
        if (!steps) throw new Error(`Scale ${scale.name} has no ${mode} mode`);
        return [scale.name, steps.map(parse)];
      }),
  );
}

export const radixGenerator: Generator = {
  name: "radix",
  generate({ solid, kind, mode, base }) {
    const background = base.background[mode];
    if (!background) throw new Error(`The base has no ${mode} background`);
    const backgroundColor = new Color(background).to("oklch");
    const source = new Color(solid).to("oklch");
    const grayNames = base.scales.filter((s) => s.kind === "gray").map((s) => s.name);

    if (kind === "gray") {
      return getScaleFromColor(source, toScales(base, mode, "gray"), backgroundColor, grayNames).map(
        toCss,
      );
    }

    const scale = getScaleFromColor(source, toScales(base, mode), backgroundColor, grayNames);
    // The original replaces a pure white or black accent with the gray scale. The benchmark
    // inputs are never pure white or black, so that branch is left out.
    const accent9 = getStep9Color(scale, source);
    scale[8] = accent9;
    scale[9] = getButtonHoverColor(accent9, [scale]);

    // Limit saturation of the text colors
    const textChroma = Math.max(scale[8]!.coords[1]!, scale[7]!.coords[1]!);
    scale[10]!.coords[1] = Math.min(textChroma, scale[10]!.coords[1]!);
    scale[11]!.coords[1] = Math.min(textChroma, scale[11]!.coords[1]!);

    return scale.map(toCss);
  },
};

function getStep9Color(scale: Scale, accentBaseColor: Color): Color {
  const referenceBackgroundColor = scale[0]!;
  const distance = accentBaseColor.deltaEOK(referenceBackgroundColor) * 100;

  // If the accent base color is close to the page background color, it's likely
  // white on white or black on black, so we want to return something that makes sense instead
  if (distance < 25) {
    return scale[8]!;
  }

  return accentBaseColor;
}

function getButtonHoverColor(source: Color, scales: Scale[]) {
  const [L, C, H] = source.coords as [number, number, number];
  const newL = L > 0.4 ? L - 0.03 / (L + 0.1) : L + 0.03 / (L + 0.1);
  const newC = L > 0.4 && !isNaN(H) ? C * 0.93 + 0 : C;
  const buttonHoverColor = new Color("oklch", [newL, newC, H]);

  // Find closest in-scale color to donate the chroma and hue.
  let closestColor = buttonHoverColor;
  let minDistance = Infinity;

  for (const scale of scales) {
    for (const color of scale) {
      const distance = buttonHoverColor.deltaEOK(color);
      if (distance < minDistance) {
        minDistance = distance;
        closestColor = color;
      }
    }
  }

  buttonHoverColor.coords[1] = closestColor.coords[1];
  buttonHoverColor.coords[2] = closestColor.coords[2];
  return buttonHoverColor;
}

function getScaleFromColor(
  source: Color,
  scales: Record<string, Scale>,
  backgroundColor: Color,
  grayScaleNames: string[],
): Scale {
  const allColors: { scale: string; color: Color; distance: number }[] = [];

  for (const [name, scale] of Object.entries(scales)) {
    for (const color of scale) {
      allColors.push({ scale: name, distance: source.deltaEOK(color), color });
    }
  }

  allColors.sort((a, b) => a.distance - b.distance);

  // Remove non-unique scales
  const closestColors = allColors.filter(
    (color, i, arr) => i === arr.findIndex((value) => value.scale === color.scale),
  );

  // If the next two closest colors are both grays, remove the second one until it's not a gray anymore.
  const allAreGrays = closestColors.every((color) => grayScaleNames.includes(color.scale));
  if (!allAreGrays && grayScaleNames.includes(closestColors[0]!.scale)) {
    while (grayScaleNames.includes(closestColors[1]!.scale)) {
      closestColors.splice(1, 1);
    }
  }

  const colorA = closestColors[0]!;
  const colorB = closestColors[1]!;

  // Mix the two closest scales in the ratio of the tangents of the triangle
  // formed by the source color and the two closest colors (see the original source).
  const a = colorB.distance;
  const b = colorA.distance;
  const c = colorA.color.deltaEOK(colorB.color);

  const cosA = (b ** 2 + c ** 2 - a ** 2) / (2 * b * c);
  const sinA = Math.sin(Math.acos(cosA));
  const cosB = (a ** 2 + c ** 2 - b ** 2) / (2 * a * c);
  const sinB = Math.sin(Math.acos(cosB));

  const tanC1 = cosA / sinA;
  const tanC2 = cosB / sinB;
  const ratio = Math.max(0, tanC1 / tanC2) * 0.5;

  const scaleA = scales[colorA.scale]!;
  const scaleB = scales[colorB.scale]!;
  const scale = scaleA.map((color, i) =>
    new Color(Color.mix(color, scaleB[i]!, ratio)).to("oklch"),
  );

  // Get the closest color from the pre-mixed scale we created
  const baseColor = scale.slice().sort((a, b) => source.deltaEOK(a) - source.deltaEOK(b))[0]!;

  // Note the chroma difference between the source color and the base color
  const ratioC = source.coords[1]! / baseColor.coords[1]!;

  // Modify hue and chroma of the scale to match the source color
  for (const color of scale) {
    color.coords[1] = Math.min(source.coords[1]! * 1.5, color.coords[1]! * ratioC);
    color.coords[2] = source.coords[2]!;
  }

  // Light mode
  if (scale[0]!.coords[0]! > 0.5) {
    const lightnessScale = scale.map(({ coords }) => coords[0]!);
    const backgroundL = Math.max(0, Math.min(1, backgroundColor.coords[0]!));
    const newLightnessScale = transposeProgressionStart(
      backgroundL,
      // Add white as the first "step" of the light scale
      [1, ...lightnessScale],
      lightModeEasing,
    );

    // Remove the step we added
    newLightnessScale.shift();

    newLightnessScale.forEach((lightness, i) => {
      scale[i]!.coords[0] = lightness;
    });

    return scale;
  }

  // Dark mode
  const ease: Easing = [...darkModeEasing];
  const referenceBackgroundColorL = scale[0]!.coords[0]!;
  const backgroundColorL = Math.max(0, Math.min(1, backgroundColor.coords[0]!));

  // If background is lighter than step 0, we want to gradually change the easing to linear
  const ratioL = backgroundColorL / referenceBackgroundColorL;

  if (ratioL > 1) {
    const maxRatio = 1.5;

    for (let i = 0; i < ease.length; i++) {
      const metaRatio = (ratioL - 1) * (maxRatio / (maxRatio - 1));
      ease[i] = ratioL > maxRatio ? 0 : Math.max(0, ease[i]! * (1 - metaRatio));
    }
  }

  const lightnessScale = scale.map(({ coords }) => coords[0]!);
  const backgroundL = backgroundColor.coords[0]!;
  const newLightnessScale = transposeProgressionStart(backgroundL, lightnessScale, ease);

  newLightnessScale.forEach((lightness, i) => {
    scale[i]!.coords[0] = lightness;
  });

  return scale;
}

type Easing = [number, number, number, number];
const darkModeEasing: Easing = [1, 0, 1, 0];
const lightModeEasing: Easing = [0, 2, 0, 2];

function transposeProgressionStart(to: number, arr: number[], curve: Easing) {
  const fn = BezierEasing(...curve);
  const lastIndex = arr.length - 1;
  const diff = arr[0]! - to;
  return arr.map((n, i) => n - diff * fn(1 - i / lastIndex));
}
