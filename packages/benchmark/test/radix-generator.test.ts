import { radixBase } from "@color/base-radix";
import Color from "colorjs.io";
import { expect, test } from "vitest";
import { radixGenerator } from "../src/radix-generator.ts";

// Expected OKLCH values, rounded to 3 decimals, come from the unmodified original source
// (radix-ui/website components/generate-radix-colors.tsx) with the full Radix base.
const round = (colors: readonly string[]) =>
  colors.map((color) => new Color(color).to("oklch").coords.map((v) => (v === null || Number.isNaN(v) ? null : Math.round(v * 1000) / 1000)));

const cases = [
  {
    solid: "#3d63dd", kind: "color", mode: "light", background: "#ffffff",
    expected: [
      [0.994,  0.001,  266.755],
      [0.983,  0.008,  266.755],
      [0.961,  0.017,  266.755],
      [0.935,  0.034,  266.755],
      [0.903,  0.051,  266.755],
      [0.863,  0.071,  266.755],
      [0.807,  0.087,  266.755],
      [0.73,  0.113,  266.755],
      [0.543,  0.191,  266.755],
      [0.497,  0.173,  266.755],
      [0.51,  0.173,  266.755],
      [0.313,  0.086,  266.755],
    ],
  },
  {
    solid: "#ffc53d", kind: "color", mode: "light", background: "#ffffff",
    expected: [
      [0.994,  0.003,  84.13],
      [0.987,  0.022,  84.13],
      [0.97,  0.066,  84.13],
      [0.947,  0.099,  84.13],
      [0.92,  0.125,  84.13],
      [0.881,  0.116,  84.13],
      [0.829,  0.112,  84.13],
      [0.76,  0.128,  84.13],
      [0.871,  0.168,  84.13],
      [0.84,  0.157,  84.13],
      [0.57,  0.131,  84.13],
      [0.353,  0.043,  84.13],
    ],
  },
  {
    solid: "#8b8d98", kind: "gray", mode: "light", background: "#ffffff",
    expected: [
      [0.991,  0.001,  277.7],
      [0.982,  0.003,  277.7],
      [0.956,  0.005,  277.7],
      [0.931,  0.006,  277.7],
      [0.91,  0.008,  277.7],
      [0.888,  0.009,  277.7],
      [0.853,  0.012,  277.7],
      [0.794,  0.016,  277.7],
      [0.646,  0.016,  277.7],
      [0.61,  0.016,  277.7],
      [0.503,  0.014,  277.7],
      [0.241,  0.01,  277.7],
    ],
  },
  {
    solid: "#3d63dd", kind: "color", mode: "dark", background: "#111111",
    expected: [
      [0.178,  0.025,  266.755],
      [0.207,  0.03,  266.755],
      [0.271,  0.069,  266.755],
      [0.318,  0.093,  266.755],
      [0.361,  0.105,  266.755],
      [0.404,  0.111,  266.755],
      [0.45,  0.12,  266.755],
      [0.503,  0.137,  266.755],
      [0.543,  0.191,  266.755],
      [0.497,  0.137,  266.755],
      [0.777,  0.123,  266.755],
      [0.911,  0.043,  266.755],
    ],
  },
  {
    solid: "#ffc53d", kind: "color", mode: "dark", background: "#111111",
    expected: [
      [0.178,  0.011,  84.13],
      [0.211,  0.016,  84.13],
      [0.257,  0.038,  84.13],
      [0.296,  0.062,  84.13],
      [0.336,  0.071,  84.13],
      [0.387,  0.068,  84.13],
      [0.453,  0.071,  84.13],
      [0.536,  0.084,  84.13],
      [0.854,  0.157,  84.13],
      [0.822,  0.157,  84.13],
      [0.873,  0.153,  84.13],
      [0.935,  0.063,  84.13],
    ],
  },
  {
    solid: "#8b8d98", kind: "gray", mode: "dark", background: "#111111",
    expected: [
      [0.178,  0.004,  277.7],
      [0.215,  0.004,  277.7],
      [0.255,  0.005,  277.7],
      [0.284,  0.008,  277.7],
      [0.314,  0.009,  277.7],
      [0.35,  0.01,  277.7],
      [0.402,  0.012,  277.7],
      [0.492,  0.016,  277.7],
      [0.54,  0.017,  277.7],
      [0.586,  0.016,  277.7],
      [0.77,  0.014,  277.7],
      [0.949,  0.003,  277.7],
    ],
  },
] as const;

test.each(cases)("$kind $solid in $mode mode matches the original", ({ expected, ...input }) => {
  expect(round(radixGenerator.generate({ ...input, base: radixBase }))).toEqual(expected);
});

test("amber held out in dark mode matches the original with the same scale removed", () => {
  const base = { ...radixBase, scales: radixBase.scales.filter((scale) => scale.name !== "amber") };
  const generated = radixGenerator.generate({
    solid: "color(display-p3 1 0.77 0.26)", kind: "color", mode: "dark", background: "#111111", base,
  });
  expect(round(generated)).toEqual([
    [0.178, 0.012, 81.37], [0.208, 0.017, 81.37], [0.258, 0.044, 81.37], [0.293, 0.068, 81.37],
    [0.334, 0.076, 81.37], [0.385, 0.075, 81.37], [0.452, 0.079, 81.37], [0.537, 0.094, 81.37],
    [0.856, 0.178, 81.37], [0.825, 0.178, 81.37], [0.866, 0.148, 81.37], [0.936, 0.064, 81.37],
  ]);
});
