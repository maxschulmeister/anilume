import { radixBase } from "@color/base-radix";
import Color from "colorjs.io";
import { expect, test } from "vitest";
import { radixGenerator } from "../src/radix-generator.ts";

// Expected values come from the unmodified original source
// (radix-ui/website components/generate-radix-colors.tsx) with the full Radix base.
const hex = (colors: readonly string[]) =>
  colors.map((color) => new Color(color).to("srgb").toString({ format: "hex" }));

const cases = [
  {
    solid: "#3d63dd", kind: "color", mode: "light", background: "#ffffff",
    expected: ["#fdfdfe", "#f7f9ff", "#edf2fe", "#dfeaff", "#d0dfff", "#bdd1ff", "#a6bff9", "#87a5ef", "#3d63dd", "#3657c3", "#395bc7", "#1d2e5c"],
  },
  {
    solid: "#ffc53d", kind: "color", mode: "light", background: "#ffffff",
    expected: ["#fefdfb", "#fffaea", "#fff2c3", "#ffe9a0", "#ffde7f", "#fcd27a", "#e9c16e", "#d7a944", "#ffca2f", "#fac137", "#9b6f00", "#463a20"],
  },
  {
    solid: "#8b8d98", kind: "gray", mode: "light", background: "#ffffff",
    expected: ["#fcfcfd", "#f9f9fb", "#eff0f3", "#e7e8ec", "#e0e1e6", "#d8d9e0", "#cdced7", "#b9bbc6", "#8b8d98", "#80828d", "#62636c", "#1e1f24"],
  },
  {
    solid: "#3d63dd", kind: "color", mode: "dark", background: "#111111",
    expected: ["#0c111c", "#111725", "#172448", "#1d2e61", "#243974", "#2d4484", "#375098", "#405eb2", "#3d63dd", "#3f5cb0", "#93b4ff", "#d5e2ff"],
  },
  {
    solid: "#ffc53d", kind: "color", mode: "dark", background: "#111111",
    expected: ["#13110c", "#1c1810", "#2c220c", "#3b2900", "#483300", "#554112", "#695323", "#84692e", "#ffc53d", "#f4bb2e", "#ffcc4c", "#fee7ba"],
  },
  {
    solid: "#8b8d98", kind: "gray", mode: "dark", background: "#111111",
    expected: ["#111113", "#19191b", "#222325", "#292a2e", "#303136", "#393a40", "#46484f", "#5f606a", "#6c6e79", "#797b86", "#b2b3bd", "#eeeef0"],
  },
] as const;

test.each(cases)("$kind $solid in $mode mode matches the original", ({ expected, ...input }) => {
  expect(hex(radixGenerator.generate({ ...input, base: radixBase }))).toEqual(expected);
});
