import type { ReferenceBase } from "@color/engine";
import { expect, test } from "vitest";
import { leaveOneOut, type Generator } from "../src/leave-one-out.ts";

const black = Array<string>(12).fill("#000");
const white = Array<string>(12).fill("#fff");
const base: ReferenceBase = {
  name: "test",
  scales: [
    { name: "black", kind: "color", light: black, dark: white },
    { name: "white", kind: "color", light: white, dark: black },
    { name: "mid", kind: "gray", light: black, dark: black },
  ],
};

test("the generator does not see the held-out scale", () => {
  const seen: string[][] = [];
  const spy: Generator = {
    name: "spy",
    generate: (input) => {
      seen.push(input.base.scales.map((scale) => scale.name));
      return black;
    },
  };
  leaveOneOut(spy, base, "light");
  expect(seen).toEqual([
    ["white", "mid"],
    ["black", "mid"],
    ["black", "white"],
  ]);
});

test("the generator gets step 9, the kind, the mode and the background", () => {
  const inputs: unknown[] = [];
  const spy: Generator = {
    name: "spy",
    generate: ({ solid, kind, mode, background }) => {
      inputs.push({ solid, kind, mode, background });
      return black;
    },
  };
  leaveOneOut(spy, base, "dark");
  expect(inputs).toEqual([
    { solid: "#fff", kind: "color", mode: "dark", background: "#111111" },
    { solid: "#000", kind: "color", mode: "dark", background: "#111111" },
    { solid: "#000", kind: "gray", mode: "dark", background: "#111111" },
  ]);
});

test("the score is the mean CIEDE2000 difference to the official steps", () => {
  const allBlack: Generator = { name: "black", generate: () => black };
  const result = leaveOneOut(allBlack, base, "light");
  // Black to white is 100 in CIEDE2000.
  expect(result.scales.map((scale) => scale.score)).toEqual([0, 100, 0]);
  expect(result.score).toBeCloseTo(100 / 3, 6);
  expect(result).toMatchObject({ generator: "black", mode: "light" });
});
